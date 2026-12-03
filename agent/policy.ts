// SPDX-License-Identifier: MIT
/**
 * Policy — the guardrails. An agent that moves money unsupervised needs
 * hard limits, checked BEFORE any quote is acted on and BEFORE any swap
 * is sent. Every check returns a reason string; a failed check blocks
 * execution of that slice, never the whole run silently.
 */

export interface Policy {
  /** Max input per single swap, in input-token smallest units (e.g. wei). */
  maxPerTx: bigint;
  /** Max slippage in basis points (50 = 0.5%). */
  maxSlippageBps: number;
  /** Allowlisted token addresses (input + all targets must be on it). */
  allowlist: string[];
  /** Default true: plan + quote only, never send a transaction. */
  dryRun: boolean;
}

export const DEFAULT_POLICY: Policy = {
  maxPerTx: 500_000_000_000_000_000n, // 0.5 ETH/WETH
  maxSlippageBps: 50, // 0.5%
  allowlist: [], // filled by loadDefaultPolicy() from verified addresses
  dryRun: true,
};

export type PolicyVerdict = { ok: true } | { ok: false; reason: string };

function norm(addr: string): string {
  return addr.toLowerCase();
}

/** Check one slice against the policy. Pure function — easy to unit test. */
export function checkSlice(
  policy: Policy,
  inputToken: string,
  targetToken: string,
  amountIn: bigint,
  quotedOut: bigint | null,
  expectedOut: bigint | null,
): PolicyVerdict {
  if (amountIn <= 0n) return { ok: false, reason: "amount is zero" };
  if (amountIn > policy.maxPerTx) {
    return { ok: false, reason: `amount ${amountIn} exceeds per-tx cap ${policy.maxPerTx}` };
  }
  const allow = new Set(policy.allowlist.map(norm));
  if (!allow.has(norm(inputToken))) {
    return { ok: false, reason: `input token ${inputToken} not on allowlist` };
  }
  if (!allow.has(norm(targetToken))) {
    return { ok: false, reason: `target token ${targetToken} not on allowlist` };
  }
  // F1 fix: zero-output guard MUST run before the slippage block. The
  // production caller passes expectedOut == quotedOut, so when the quote
  // is 0 the old `expectedOut > 0n` gate skipped this whole block and a
  // zero quote returned { ok: true } — a live swap would then run with
  // amountOutMinimum = 0 (no price protection at all).
  if (quotedOut !== null && quotedOut <= 0n) {
    return { ok: false, reason: "quote returned zero output" };
  }
  if (expectedOut !== null && expectedOut <= 0n) {
    return { ok: false, reason: "expected output is zero" };
  }
  if (quotedOut !== null && expectedOut !== null) {
    // Implied slippage vs the quote the agent just took: if the live quote
    // moved against us by more than maxSlippageBps, refuse.
    const dropBps = Number(((expectedOut - quotedOut) * 10_000n) / expectedOut);
    if (dropBps > policy.maxSlippageBps) {
      return { ok: false, reason: `quote moved ${dropBps} bps against us, over max ${policy.maxSlippageBps} bps` };
    }
  }
  return { ok: true };
}

/** amountOutMinimum for a swap given a quote and max slippage. */
export function amountOutMinimum(quotedOut: bigint, maxSlippageBps: number): bigint {
  if (maxSlippageBps < 0 || maxSlippageBps > 10_000) {
    throw new Error(`maxSlippageBps out of range: ${maxSlippageBps}`);
  }
  return (quotedOut * BigInt(10_000 - maxSlippageBps)) / 10_000n;
}
