// SPDX-License-Identifier: MIT
/**
 * Quote — price a swap via Uniswap V3 QuoterV2 ON-CHAIN (eth_call).
 *
 * This is the primary pricing path and needs NO API key, NO funds, NO
 * account: QuoterV2.quoteExactInputSingle is called with staticCall, so a
 * quote is a free read against Sepolia. For each fee tier (500/3000/10000)
 * we ask the Quoter and keep the best amountOut; a tier with no pool (or
 * no liquidity) is skipped, not fatal.
 *
 * Why not the Uniswap API? POST /v1/quote without a key returns
 * {"errorCode":"ACCESS_DENIED"} (verified 27 Nov 2026). The API client
 * (uniswap-api.ts) exists as an optional path when UNISWAP_API_KEY is set,
 * but the agent never depends on it. See FEEDBACK.md.
 */

import { Contract, JsonRpcProvider } from "ethers";
import { ADDRESSES, FEE_TIERS, QUOTER_V2_ABI, SEPOLIA_RPC_URL } from "./addresses.js";

export interface Quote {
  tokenIn: string;
  tokenOut: string;
  amountIn: bigint;
  amountOut: bigint;
  fee: number;
  gasEstimate: bigint;
  source: "quoter-v2";
}

export interface QuoteError {
  tokenIn: string;
  tokenOut: string;
  amountIn: bigint;
  fee: number;
  error: string;
}

export interface QuoteAttemptResult {
  quote: Quote | null;
  /** F6 fix: why each failed fee tier failed — no longer thrown away. */
  failures: QuoteError[];
}

/**
 * F6 fix: one-line-per-tier failure summary, e.g.
 * "fee 500: <reason>; fee 3000: <reason>". Empty string when nothing failed.
 */
export function formatQuoteFailures(failures: QuoteError[]): string {
  return failures.map((f) => `fee ${f.fee}: ${f.error}`).join("; ");
}

export function getProvider(rpcUrl: string = SEPOLIA_RPC_URL): JsonRpcProvider {
  return new JsonRpcProvider(rpcUrl);
}

/** Quote one exact-input swap on a single fee tier. Throws if the pool has no liquidity. */
export async function quoteSingleTier(
  provider: JsonRpcProvider,
  tokenIn: string,
  tokenOut: string,
  amountIn: bigint,
  fee: number,
): Promise<Quote> {
  const quoter = new Contract(ADDRESSES.QUOTER_V2, QUOTER_V2_ABI, provider);
  const params = {
    tokenIn,
    tokenOut,
    amountIn,
    fee,
    sqrtPriceLimitX96: 0n,
  };
  const [amountOut, , , gasEstimate]: [bigint, bigint, number, bigint] =
    await quoter.quoteExactInputSingle.staticCall(params);
  return { tokenIn, tokenOut, amountIn, amountOut, fee, gasEstimate, source: "quoter-v2" };
}

/**
 * Quote across all fee tiers, return the best (largest amountOut) plus the
 * per-tier failure reasons (F6). Returns quote=null when NO tier quotes
 * (e.g. no pool / no liquidity) — the caller treats that as "cannot price
 * this slice", never as zero. `quoteFn` is injectable so unit tests can
 * drive the tier loop without a live RPC.
 */
export async function quoteBestFeeDetailed(
  provider: JsonRpcProvider,
  tokenIn: string,
  tokenOut: string,
  amountIn: bigint,
  quoteFn: typeof quoteSingleTier = quoteSingleTier,
): Promise<QuoteAttemptResult> {
  const attempts = await Promise.allSettled(
    FEE_TIERS.map((fee) => quoteFn(provider, tokenIn, tokenOut, amountIn, fee)),
  );
  let best: Quote | null = null;
  const failures: QuoteError[] = [];
  attempts.forEach((a, i) => {
    if (a.status === "fulfilled") {
      if (best === null || a.value.amountOut > best.amountOut) best = a.value;
    } else {
      failures.push({
        tokenIn,
        tokenOut,
        amountIn,
        fee: FEE_TIERS[i],
        error: a.reason instanceof Error ? a.reason.message : String(a.reason),
      });
    }
  });
  return { quote: best, failures };
}

export async function quoteBestFee(
  provider: JsonRpcProvider,
  tokenIn: string,
  tokenOut: string,
  amountIn: bigint,
): Promise<Quote | null> {
  return (await quoteBestFeeDetailed(provider, tokenIn, tokenOut, amountIn)).quote;
}
