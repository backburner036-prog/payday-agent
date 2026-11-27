// SPDX-License-Identifier: MIT
/**
 * Split plan — the 50/30/20 payday split.
 *
 * Logic adapted (with full disclosure, see README.md + AI_USAGE.md) from
 * payday-splitter (Reactive Omni submission, src/PaydaySplitter.sol):
 * shares in basis points summing to 10_000; integer-division dust remainder
 * goes to the LAST bucket. That contract splits escrowed ETH to three
 * beneficiary addresses; this agent instead splits one payday amount into
 * token-target buckets and swaps each via Uniswap V3. Same arithmetic,
 * different chain, different execution.
 */

export interface Bucket {
  /** Human name, e.g. "needs". */
  name: string;
  /** Share in basis points (1 bp = 0.01%). Must sum to 10_000 across buckets. */
  bps: number;
  /** Token the bucket is converted to. Same as input token = hold, no swap. */
  targetToken: string;
}

export interface SplitPlan {
  /** Input token of the payday (e.g. WETH). */
  inputToken: string;
  buckets: Bucket[];
}

export interface SplitSlice {
  bucket: Bucket;
  /** Amount of input token for this bucket (wei / smallest unit). */
  amountIn: bigint;
  /** True when target == input: no swap needed, funds stay put. */
  isHold: boolean;
}

export const BPS_DENOMINATOR = 10_000;

/** Default plan: 50% needs -> USDC, 30% savings -> DAI, 20% fun -> hold WETH. */
export function defaultPlan(inputToken: string, needs: string, savings: string): SplitPlan {
  return {
    inputToken,
    buckets: [
      { name: "needs", bps: 5000, targetToken: needs },
      { name: "savings", bps: 3000, targetToken: savings },
      { name: "fun", bps: 2000, targetToken: inputToken },
    ],
  };
}

export class BadPlanError extends Error {}

/** Validate a plan: non-empty, bps sum to exactly 10_000, no zero/negative shares. */
export function validatePlan(plan: SplitPlan): void {
  if (!plan.buckets || plan.buckets.length === 0) throw new BadPlanError("plan has no buckets");
  if (!/^0x[0-9a-fA-F]{40}$/.test(plan.inputToken)) {
    throw new BadPlanError(`bad input token address: ${plan.inputToken}`);
  }
  let sum = 0;
  for (const b of plan.buckets) {
    if (!Number.isInteger(b.bps) || b.bps <= 0) {
      throw new BadPlanError(`bucket "${b.name}" has invalid bps: ${b.bps}`);
    }
    if (!/^0x[0-9a-fA-F]{40}$/.test(b.targetToken)) {
      throw new BadPlanError(`bucket "${b.name}" has bad target token: ${b.targetToken}`);
    }
    sum += b.bps;
  }
  if (sum !== BPS_DENOMINATOR) {
    throw new BadPlanError(`bucket bps sum to ${sum}, must be ${BPS_DENOMINATOR}`);
  }
}

/**
 * Split `total` across the plan's buckets.
 * Dust remainder from integer division goes to the LAST bucket
 * (same rule as PaydaySplitter.splitPayday).
 */
export function splitAmount(plan: SplitPlan, total: bigint): SplitSlice[] {
  validatePlan(plan);
  if (total <= 0n) throw new BadPlanError(`payday amount must be > 0, got ${total}`);
  const slices: SplitSlice[] = [];
  let allocated = 0n;
  for (let i = 0; i < plan.buckets.length; i++) {
    const bucket = plan.buckets[i];
    let amount: bigint;
    if (i === plan.buckets.length - 1) {
      amount = total - allocated; // dust remainder lands here
    } else {
      amount = (total * BigInt(bucket.bps)) / BigInt(BPS_DENOMINATOR);
      allocated += amount;
    }
    slices.push({
      bucket,
      amountIn: amount,
      isHold: bucket.targetToken.toLowerCase() === plan.inputToken.toLowerCase(),
    });
  }
  return slices;
}
