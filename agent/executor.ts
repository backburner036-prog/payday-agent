// SPDX-License-Identifier: MIT
/**
 * Executor — turn a quote into a real SwapRouter02 swap.
 *
 * Safety order, always:
 *   1. Policy check (cap / allowlist / slippage) — done by the caller.
 *   2. amountOutMinimum = quote * (1 - maxSlippageBps) — the swap reverts
 *      on-chain if the pool moves past it, so the agent can never be
 *      front-run into a terrible fill.
 *   3. ERC20 approve(router, amountIn) only if allowance is insufficient.
 *   4. Local deadline guard: the quote is only valid for 20 minutes
 *      (deadline = quote time + 20 min). SwapRouter02 exactInputSingle
 *      has NO deadline field in its struct, so the deadline is enforced
 *      locally — refuse to send once past it. On-chain price
 *      protection is amountOutMinimum (step 2), never the deadline.
 *
 * The executor NEVER runs unless the caller passes execute=true AND the
 * policy dryRun flag is false. Default everywhere is dry-run: build the
 * calldata, log it, send nothing.
 */

import { Contract, JsonRpcProvider, Wallet, type TransactionReceipt } from "ethers";
import { ADDRESSES, ERC20_ABI, SEPOLIA_CHAIN_ID, SWAP_ROUTER_02_ABI } from "./addresses.js";
import { amountOutMinimum } from "./policy.js";
import type { Quote } from "./quote.js";

export interface SwapResult {
  tokenIn: string;
  tokenOut: string;
  amountIn: bigint;
  amountOut: bigint;
  fee: number;
  txHash: string;
  blockNumber: number;
}

export interface DryRunSwap {
  dryRun: true;
  tokenIn: string;
  tokenOut: string;
  amountIn: bigint;
  amountOut: bigint;
  amountOutMinimum: bigint;
  fee: number;
  router: string;
  calldata: string;
  /** Recipient encoded in the calldata. */
  recipient: string;
  /**
   * F5 fix: true when the recipient is a placeholder (dry-run has no
   * signer, so the zero address is encoded). Calldata with a placeholder
   * recipient MUST NOT be sent as-is — replace the recipient first.
   */
  recipientIsPlaceholder: boolean;
  /**
   * F3 fix: local validity deadline (unix seconds, quote time + 20 min).
   * Informational only — exactInputSingle carries no deadline on-chain,
   * so this is NOT enforced by the router; the live path enforces it
   * locally via assertDeadlineValid before sending.
   */
  deadline: number;
}

/** Build the exactInputSingle calldata without sending anything. */
export async function buildSwapCalldata(
  quote: Quote,
  recipient: string,
  maxSlippageBps: number,
  isPlaceholderRecipient = false,
): Promise<DryRunSwap> {
  const router = new Contract(ADDRESSES.SWAP_ROUTER_02, SWAP_ROUTER_02_ABI);
  const minOut = amountOutMinimum(quote.amountOut, maxSlippageBps);
  const deadline = Math.floor(Date.now() / 1000) + 20 * 60;
  const calldata = router.interface.encodeFunctionData("exactInputSingle", [
    {
      tokenIn: quote.tokenIn,
      tokenOut: quote.tokenOut,
      fee: quote.fee,
      recipient,
      amountIn: quote.amountIn,
      amountOutMinimum: minOut,
      sqrtPriceLimitX96: 0n,
    },
  ]);
  return {
    dryRun: true,
    tokenIn: quote.tokenIn,
    tokenOut: quote.tokenOut,
    amountIn: quote.amountIn,
    amountOut: quote.amountOut,
    amountOutMinimum: minOut,
    fee: quote.fee,
    router: ADDRESSES.SWAP_ROUTER_02,
    calldata,
    recipient,
    recipientIsPlaceholder: isPlaceholderRecipient,
    deadline,
  };
}

/**
 * F3 fix: pure deadline guard. SwapRouter02 exactInputSingle has no
 * deadline field, so the 20-minute validity window is enforced locally:
 * refuse to send once the quote is stale. Throws when now is past the
 * deadline; the boundary second (now === deadline) still passes.
 *
 * R2: a missing/invalid deadline also throws — a caller that forgets
 * the deadline must never silently get a fresh one. Fail closed.
 */
export function assertDeadlineValid(
  deadline: number,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): void {
  if (!Number.isFinite(deadline)) {
    throw new Error("swap deadline missing or invalid — refusing to send without a quote-time deadline");
  }
  if (nowSeconds > deadline) {
    throw new Error(
      `swap deadline expired: quote valid until ${deadline}, now ${nowSeconds} — re-quote instead of sending a stale swap`,
    );
  }
}

/**
 * F4 fix: receipt check shared by the approve tx and the swap tx.
 * A failed tx must never read as success.
 */
export function assertReceiptOk(receipt: TransactionReceipt | null, label: string): asserts receipt {
  if (!receipt || receipt.status !== 1) {
    throw new Error(`${label} failed (status ${receipt?.status})`);
  }
}

/**
 * F2 fix: verify the provider is really on Sepolia before any live
 * execution. SEPOLIA_CHAIN_ID was exported but never used, and rpcUrl can
 * be overridden via env — one wrong RPC (e.g. mainnet) would have quoted
 * and swapped on the wrong chain with real funds. Fail-closed: throw on
 * mismatch. Live-only: dry-run callers never call this.
 */
export async function verifyChainId(
  provider: Pick<JsonRpcProvider, "getNetwork">,
  expectedChainId: number = SEPOLIA_CHAIN_ID,
): Promise<number> {
  const network = await provider.getNetwork();
  const actual = Number(network.chainId);
  if (actual !== expectedChainId) {
    throw new Error(
      `chain mismatch: provider chainId ${actual}, expected ${expectedChainId} (Sepolia) — refusing to execute`,
    );
  }
  return actual;
}

/** Execute a quoted swap with a signer. Caller must have policy-checked first. */
export async function executeSwap(
  provider: JsonRpcProvider,
  signer: Wallet,
  quote: Quote,
  maxSlippageBps: number,
  /**
   * R2: quote-time deadline (unix seconds, quote time + 20 min) — REQUIRED.
   * There used to be a silent default (send time + 20 min) which made the
   * guard pass trivially whenever a caller forgot to pass the deadline.
   * Callers MUST pass the deadline recorded when the quote was taken, so
   * a swap delayed past its validity window is refused, not sent.
   */
  deadline: number,
): Promise<SwapResult> {
  // Defense in depth: the caller (runPayday) already verifies once before
  // the loop; re-check here so no live path can reach a swap unchecked.
  await verifyChainId(provider);
  // F3: refuse to send a stale swap (e.g. RPC/approve was slow and the
  // quote is older than its 20-minute validity window).
  assertDeadlineValid(deadline);
  const recipient = await signer.getAddress();
  const token = new Contract(quote.tokenIn, ERC20_ABI, signer);
  const allowance: bigint = await token.allowance(recipient, ADDRESSES.SWAP_ROUTER_02);
  if (allowance < quote.amountIn) {
    const approveTx = await token.approve(ADDRESSES.SWAP_ROUTER_02, quote.amountIn);
    // F4: check the approve receipt like the swap receipt below — a
    // failed approve used to read as success (fail-closed only because
    // the swap then reverted on allowance).
    const approveReceipt: TransactionReceipt | null = await approveTx.wait();
    assertReceiptOk(approveReceipt, `approve ${quote.tokenIn} for router`);
  }
  const router = new Contract(ADDRESSES.SWAP_ROUTER_02, SWAP_ROUTER_02_ABI, signer);
  const minOut = amountOutMinimum(quote.amountOut, maxSlippageBps);
  const tx = await router.exactInputSingle({
    tokenIn: quote.tokenIn,
    tokenOut: quote.tokenOut,
    fee: quote.fee,
    recipient,
    amountIn: quote.amountIn,
    amountOutMinimum: minOut,
    sqrtPriceLimitX96: 0n,
  });
  const receipt: TransactionReceipt | null = await tx.wait();
  assertReceiptOk(receipt, `swap tx ${tx.hash}`);
  return {
    tokenIn: quote.tokenIn,
    tokenOut: quote.tokenOut,
    amountIn: quote.amountIn,
    amountOut: quote.amountOut,
    fee: quote.fee,
    txHash: tx.hash,
    blockNumber: receipt.blockNumber,
  };
}
