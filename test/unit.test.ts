// Unit tests — pure logic, no network. Run: npm test
import { describe, expect, it } from "vitest";
import { defaultPlan, splitAmount, validatePlan, BadPlanError, BPS_DENOMINATOR } from "../agent/plan.js";
import { amountOutMinimum, checkSlice, DEFAULT_POLICY } from "../agent/policy.js";
import { verifyChainId } from "../agent/executor.js";
import { ADDRESSES, SEPOLIA_CHAIN_ID } from "../agent/addresses.js";

const WETH = ADDRESSES.WETH;
const USDC = ADDRESSES.USDC;
const DAI = ADDRESSES.DAI;

const policy = { ...DEFAULT_POLICY, allowlist: [WETH, USDC, DAI] };

describe("splitAmount (50/30/20)", () => {
  it("splits exactly and sums back to the total", () => {
    const plan = defaultPlan(WETH, USDC, DAI);
    const total = 1_000_000_000_000_000_000n; // 1 WETH
    const slices = splitAmount(plan, total);
    expect(slices).toHaveLength(3);
    expect(slices[0].amountIn).toBe(500_000_000_000_000_000n);
    expect(slices[1].amountIn).toBe(300_000_000_000_000_000n);
    expect(slices[2].amountIn).toBe(200_000_000_000_000_000n);
    expect(slices.reduce((a, s) => a + s.amountIn, 0n)).toBe(total);
    expect(slices[0].isHold).toBe(false);
    expect(slices[2].isHold).toBe(true); // fun holds WETH
  });

  it("dust remainder from integer division goes to the last bucket", () => {
    const plan = defaultPlan(WETH, USDC, DAI);
    const total = 101n; // 50 + 30 + 21 = 101; naive 20% = 20, remainder 1 -> last bucket
    const slices = splitAmount(plan, total);
    expect(slices[0].amountIn).toBe(50n);
    expect(slices[1].amountIn).toBe(30n);
    expect(slices[2].amountIn).toBe(21n);
    expect(slices.reduce((a, s) => a + s.amountIn, 0n)).toBe(total);
  });

  it("rejects plans whose bps do not sum to 10000", () => {
    const bad = {
      inputToken: WETH,
      buckets: [
        { name: "a", bps: 5000, targetToken: USDC },
        { name: "b", bps: 4000, targetToken: DAI },
      ],
    };
    expect(() => validatePlan(bad)).toThrow(BadPlanError);
    expect(() => splitAmount(bad, 100n)).toThrow(BadPlanError);
  });

  it("rejects zero / negative payday amounts", () => {
    const plan = defaultPlan(WETH, USDC, DAI);
    expect(() => splitAmount(plan, 0n)).toThrow(BadPlanError);
    expect(() => splitAmount(plan, -5n)).toThrow(BadPlanError);
  });

  it("bps denominator is 10000", () => {
    expect(BPS_DENOMINATOR).toBe(10_000);
  });
});

describe("policy guardrails", () => {
  it("allows a normal slice inside the cap on the allowlist", () => {
    const v = checkSlice(policy, WETH, USDC, 100_000_000_000_000_000n, 300_000_000n, 300_000_000n);
    expect(v.ok).toBe(true);
  });

  it("blocks amounts over the per-tx cap", () => {
    const v = checkSlice(policy, WETH, USDC, policy.maxPerTx + 1n, 1n, 1n);
    expect(v.ok).toBe(false);
    expect((v as { reason: string }).reason).toMatch(/cap/);
  });

  it("blocks tokens not on the allowlist", () => {
    const evil = "0x000000000000000000000000000000000000dead";
    const v = checkSlice(policy, WETH, evil, 1000n, 1000n, 1000n);
    expect(v.ok).toBe(false);
    expect((v as { reason: string }).reason).toMatch(/allowlist/);
  });

  it("blocks a quote that moved against us beyond max slippage", () => {
    // quoted 1% below expected, max is 0.5%
    const v = checkSlice(policy, WETH, USDC, 1000n, 990_000n, 1_000_000n);
    expect(v.ok).toBe(false);
    expect((v as { reason: string }).reason).toMatch(/bps/);
  });

  it("allows a quote inside max slippage", () => {
    // quoted 0.4% below expected, max is 0.5%
    const v = checkSlice(policy, WETH, USDC, 1000n, 996_000n, 1_000_000n);
    expect(v.ok).toBe(true);
  });

  it("amountOutMinimum applies max slippage exactly", () => {
    expect(amountOutMinimum(1_000_000n, 50)).toBe(995_000n); // 0.5%
    expect(amountOutMinimum(1_000_000n, 0)).toBe(1_000_000n);
    expect(() => amountOutMinimum(100n, 10_001)).toThrow();
  });

  // F1 (defect-discovery): a zero quote used to return { ok: true } when
  // expectedOut == quotedOut == 0 (the production call shape), because the
  // zero guard sat inside the `expectedOut > 0n` block.
  it("F1: blocks a zero quote when expected == quoted == 0 (production call shape)", () => {
    const v = checkSlice(policy, WETH, USDC, 1000n, 0n, 0n);
    expect(v.ok).toBe(false);
    expect((v as { reason: string }).reason).toMatch(/zero/);
  });

  it("F1: blocks a zero quote against a positive expected output", () => {
    const v = checkSlice(policy, WETH, USDC, 1000n, 0n, 1_000_000n);
    expect(v.ok).toBe(false);
    expect((v as { reason: string }).reason).toMatch(/zero/);
  });

  it("F1: blocks a zero expected output", () => {
    const v = checkSlice(policy, WETH, USDC, 1000n, 1_000_000n, 0n);
    expect(v.ok).toBe(false);
    expect((v as { reason: string }).reason).toMatch(/zero/);
  });

  it("F1: still allows a normal positive quote", () => {
    const v = checkSlice(policy, WETH, USDC, 1000n, 1_000_000n, 1_000_000n);
    expect(v.ok).toBe(true);
  });
});

describe("verifyChainId (F2)", () => {
  const mockProvider = (chainId: bigint) =>
    ({ getNetwork: async () => ({ chainId }) }) as unknown as Parameters<typeof verifyChainId>[0];

  it("allows Sepolia (11155111)", async () => {
    await expect(verifyChainId(mockProvider(BigInt(SEPOLIA_CHAIN_ID)))).resolves.toBe(SEPOLIA_CHAIN_ID);
  });

  it("blocks mainnet (chainId 1) fail-closed", async () => {
    await expect(verifyChainId(mockProvider(1n))).rejects.toThrow(/chain mismatch/);
  });

  it("blocks any other chain", async () => {
    await expect(verifyChainId(mockProvider(137n))).rejects.toThrow(/expected 11155111/);
  });
});
