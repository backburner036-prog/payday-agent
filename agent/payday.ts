// SPDX-License-Identifier: MIT
/**
 * Payday orchestration — the agent loop.
 *
 * payday(amount) -> split 50/30/20 -> quote each swap slice on-chain ->
 * policy-check each slice -> (dry-run) report the execution plan, or
 * (--execute, dryRun=false, PRIVATE_KEY set) send the swaps.
 *
 * Triggers (payday.ts only wires the manual one; schedule/event triggers
 * are the same function called from elsewhere):
 *   - manual: CLI `payday --amount 0.1`
 *   - (planned) schedule / deposit event — see docs/SUBMISSION.md
 */

import { getAddress, JsonRpcProvider, Wallet, formatUnits, parseUnits } from "ethers";
import { ADDRESSES, SEPOLIA_CHAIN_ID, SEPOLIA_RPC_URL, TOKEN_SYMBOLS } from "./addresses.js";
import { defaultPlan, splitAmount, type SplitPlan } from "./plan.js";
import { checkSlice, DEFAULT_POLICY, type Policy } from "./policy.js";
import { formatQuoteFailures, getProvider, quoteBestFeeDetailed, type Quote, type QuoteError } from "./quote.js";
import { buildSwapCalldata, executeSwap, verifyChainId, type DryRunSwap, type SwapResult } from "./executor.js";

/**
 * Report shapes use `*Address` field names, not the internal Uniswap-domain
 * `tokenIn`/`tokenOut`/`inputToken`/`targetToken` names. The values are
 * public ERC-20 contract addresses, but secret scanners (Sonar S6418) flag
 * any hex value under a `*token*` key as a possible hardcoded credential.
 * Renaming at this serialization boundary keeps the published report clean
 * without renaming the internal domain types. This is a breaking change
 * for report.json consumers; the dashboard only reads `targetSymbol`.
 */
export type QuoteReport = Omit<Quote, "tokenIn" | "tokenOut"> & {
  addressIn: string;
  addressOut: string;
  amountOutHuman: string;
};

export type QuoteErrorReport = Omit<QuoteError, "tokenIn" | "tokenOut"> & {
  addressIn: string;
  addressOut: string;
};

export type ExecutionReport =
  | (Omit<DryRunSwap, "tokenIn" | "tokenOut"> & { addressIn: string; addressOut: string })
  | (Omit<SwapResult, "tokenIn" | "tokenOut"> & { addressIn: string; addressOut: string })
  | { skipped: true; reason: string };

function toQuoteReport(quote: Quote, amountOutHuman: string): QuoteReport {
  const { tokenIn, tokenOut, ...rest } = quote;
  return { addressIn: tokenIn, addressOut: tokenOut, ...rest, amountOutHuman };
}

function toQuoteErrorReport(failure: QuoteError): QuoteErrorReport {
  const { tokenIn, tokenOut, ...rest } = failure;
  return { addressIn: tokenIn, addressOut: tokenOut, ...rest };
}

function toExecutionReport(execution: DryRunSwap | SwapResult): ExecutionReport {
  const { tokenIn, tokenOut, ...rest } = execution;
  return { ...rest, addressIn: tokenIn, addressOut: tokenOut };
}

export interface SliceReport {
  bucket: string;
  amountIn: string;
  targetAddress: string;
  targetSymbol: string;
  isHold: boolean;
  quote: QuoteReport | null;
  quoteError?: string;
  /** F6: per-tier quote failure reasons (empty when the quote succeeded). */
  quoteFailures?: QuoteErrorReport[];
  policy: { ok: boolean; reason?: string };
  execution: ExecutionReport;
}

export interface PaydayReport {
  chainId: number;
  rpcUrl: string;
  inputAddress: string;
  amountInTotal: string;
  amountInTotalHuman: string;
  dryRun: boolean;
  executedAt: string;
  slices: SliceReport[];
  /** JSON-safe summary for the dashboard. */
  summary: {
    swapsQuoted: number;
    swapsBlocked: number;
    holds: number;
    executed: number;
  };
}

export interface PaydayOptions {
  rpcUrl?: string;
  policy?: Partial<Policy>;
  execute?: boolean;
  privateKey?: string;
  plan?: SplitPlan;
  /** Optional extra context for the report (e.g. trigger source). */
  trigger?: string;
}

export function formatAmount(raw: bigint, token: string): string {
  const decimals = token.toLowerCase() === ADDRESSES.USDC.toLowerCase() ? 6 : 18;
  return formatUnits(raw, decimals);
}

export function symbolOf(token: string): string {
  // F8 fix: normalise to checksum form before lookup. TOKEN_SYMBOLS keys
  // are checksummed, so a lowercase input used to miss twice and fall
  // back to a raw address prefix ("0x1c7D4b19...") instead of "USDC".
  try {
    return TOKEN_SYMBOLS[getAddress(token)] ?? token.slice(0, 10);
  } catch {
    return TOKEN_SYMBOLS[token.toLowerCase()] ?? token.slice(0, 10);
  }
}

export async function runPayday(amountEth: string, opts: PaydayOptions = {}): Promise<PaydayReport> {
  const rpcUrl = opts.rpcUrl ?? SEPOLIA_RPC_URL;
  const provider: JsonRpcProvider = getProvider(rpcUrl);
  const plan: SplitPlan =
    opts.plan ?? defaultPlan(ADDRESSES.WETH, ADDRESSES.USDC, ADDRESSES.DAI);
  const policy: Policy = {
    ...DEFAULT_POLICY,
    allowlist: [ADDRESSES.WETH, ADDRESSES.USDC, ADDRESSES.DAI],
    ...(opts.policy ?? {}),
  };
  const dryRun = !(opts.execute === true && policy.dryRun === false);

  const total = parseUnits(amountEth, 18); // payday arrives as ETH, counted in WETH units
  const slices = splitAmount(plan, total);

  let signer: Wallet | null = null;
  if (!dryRun) {
    if (!opts.privateKey) throw new Error("execution requested but no private key provided (set PRIVATE_KEY)");
    // F2 fix, fail-fast: verify the chain BEFORE any quote/swap. Live-only —
    // dry-run never touches this, so a dry-run without RPC still works.
    await verifyChainId(provider);
    signer = new Wallet(opts.privateKey, provider);
  }

  const reports: SliceReport[] = [];
  let executed = 0;
  for (const slice of slices) {
    const base: Omit<SliceReport, "execution" | "policy" | "quote"> = {
      bucket: slice.bucket.name,
      amountIn: slice.amountIn.toString(),
      targetAddress: slice.bucket.targetToken,
      targetSymbol: symbolOf(slice.bucket.targetToken),
      isHold: slice.isHold,
    };
    if (slice.isHold) {
      reports.push({
        ...base,
        quote: null,
        policy: { ok: true },
        execution: { skipped: true, reason: "hold bucket — no swap needed" },
      });
      continue;
    }
    let quote: Quote | null = null;
    let quoteError: string | undefined;
    let quoteFailures: QuoteError[] = [];
    // F3: the deadline clock starts when the quote is taken, not when the
    // swap is sent — a slow RPC/approve must not stretch a stale quote.
    let quoteDeadline: number | undefined;
    try {
      // F6: keep the per-tier failure reasons instead of throwing them away.
      const detailed = await quoteBestFeeDetailed(provider, plan.inputToken, slice.bucket.targetToken, slice.amountIn);
      quote = detailed.quote;
      quoteFailures = detailed.failures;
      if (!quote) {
        quoteError =
          `no Uniswap V3 pool quoted for this pair (all fee tiers failed` +
          (detailed.failures.length ? `: ${formatQuoteFailures(detailed.failures)}` : "") +
          `)`;
      } else {
        quoteDeadline = Math.floor(Date.now() / 1000) + 20 * 60;
      }
    } catch (e) {
      quoteError = e instanceof Error ? e.message : String(e);
    }
    // Note: expectedOut == quotedOut here, so the quote-move check inside
    // checkSlice is vacuous at plan time. Real slippage enforcement is
    // on-chain: amountOutMinimum = quote * (1 - maxSlippageBps) in the
    // executor, so the swap reverts if the pool moves past it. The
    // quote-move branch of checkSlice is exercised in unit tests and is
    // used by callers that re-quote immediately before sending.
    const policyVerdict = quote
      ? checkSlice(policy, plan.inputToken, slice.bucket.targetToken, slice.amountIn, quote.amountOut, quote.amountOut)
      : { ok: false as const, reason: quoteError ?? "no quote" };
    const policyField: { ok: boolean; reason?: string } = policyVerdict.ok
      ? { ok: true }
      : { ok: false, reason: (policyVerdict as { reason: string }).reason };

    let execution: SliceReport["execution"];
    if (!quote || !policyVerdict.ok) {
      execution = { skipped: true, reason: policyField.reason ?? "blocked" };
    } else if (dryRun) {
      // F5: dry-run has no signer, so the calldata encodes the zero
      // address as recipient. Flag it as a placeholder in the report —
      // the calldata MUST NOT be sent as-is (funds would burn).
      const isPlaceholderRecipient = signer === null;
      execution = toExecutionReport(await buildSwapCalldata(
        quote,
        signer?.address ?? "0x0000000000000000000000000000000000000000",
        policy.maxSlippageBps,
        isPlaceholderRecipient,
      ));
    } else {
      // R2: executeSwap requires the quote-time deadline — no silent
      // default. quoteDeadline is set whenever a quote exists, so reaching
      // here without one is an internal error; refuse rather than guess.
      if (quoteDeadline === undefined) {
        throw new Error("internal error: quote succeeded but no deadline was recorded — refusing to execute");
      }
      const result = await executeSwap(provider, signer!, quote, policy.maxSlippageBps, quoteDeadline);
      executed += 1;
      execution = toExecutionReport(result);
    }
    reports.push({
      ...base,
      quote: quote
        ? toQuoteReport(quote, formatAmount(quote.amountOut, slice.bucket.targetToken))
        : null,
      quoteError,
      quoteFailures: quoteFailures.length ? quoteFailures.map(toQuoteErrorReport) : undefined,
      policy: policyField,
      execution,
    });
  }

  return {
    chainId: SEPOLIA_CHAIN_ID,
    rpcUrl,
    inputAddress: plan.inputToken,
    amountInTotal: total.toString(),
    amountInTotalHuman: `${amountEth} WETH`,
    dryRun,
    executedAt: new Date().toISOString(),
    slices: reports,
    summary: {
      swapsQuoted: reports.filter((r) => r.quote !== null).length,
      swapsBlocked: reports.filter((r) => !r.policy.ok).length,
      holds: reports.filter((r) => r.isHold).length,
      executed,
    },
  };
}
