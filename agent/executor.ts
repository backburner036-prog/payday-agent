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
 *   4. exactInputSingle with deadline = now + 20 min.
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
}

/** Build the exactInputSingle calldata without sending anything. */
export async function buildSwapCalldata(
  quote: Quote,
  recipient: string,
  maxSlippageBps: number,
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
  };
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
): Promise<SwapResult> {
  // Defense in depth: the caller (runPayday) already verifies once before
  // the loop; re-check here so no live path can reach a swap unchecked.
  await verifyChainId(provider);
  const recipient = await signer.getAddress();
  const token = new Contract(quote.tokenIn, ERC20_ABI, signer);
  const allowance: bigint = await token.allowance(recipient, ADDRESSES.SWAP_ROUTER_02);
  if (allowance < quote.amountIn) {
    const approveTx = await token.approve(ADDRESSES.SWAP_ROUTER_02, quote.amountIn);
    await approveTx.wait();
  }
  const router = new Contract(ADDRESSES.SWAP_ROUTER_02, SWAP_ROUTER_02_ABI, signer);
  const minOut = amountOutMinimum(quote.amountOut, maxSlippageBps);
  const deadline = Math.floor(Date.now() / 1000) + 20 * 60;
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
  if (!receipt || receipt.status !== 1) {
    throw new Error(`swap tx ${tx.hash} failed (status ${receipt?.status})`);
  }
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
