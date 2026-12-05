// Unit tests — pure logic, no network. Run: npm test
import { describe, expect, it } from "vitest";
import { spawn } from "node:child_process";
import { defaultPlan, splitAmount, validatePlan, BadPlanError, BPS_DENOMINATOR } from "../agent/plan.js";
import { amountOutMinimum, checkSlice, DEFAULT_POLICY } from "../agent/policy.js";
import { assertDeadlineValid, assertReceiptOk, buildSwapCalldata, executeSwap, verifyChainId } from "../agent/executor.js";
import { formatQuoteFailures, quoteBestFeeDetailed, type Quote } from "../agent/quote.js";
import { symbolOf } from "../agent/payday.js";
import { parseAmountEth } from "../agent/amount.js";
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

describe("F3 deadline guard (exactInputSingle has no deadline field)", () => {
  it("assertDeadlineValid passes before the deadline and at the boundary second", () => {
    expect(() => assertDeadlineValid(2000, 1999)).not.toThrow();
    expect(() => assertDeadlineValid(2000, 2000)).not.toThrow();
  });

  it("assertDeadlineValid throws once past the deadline", () => {
    expect(() => assertDeadlineValid(2000, 2001)).toThrow(/deadline expired/);
  });

  it("buildSwapCalldata returns the local deadline (quote time + 20 min)", async () => {
    const before = Math.floor(Date.now() / 1000);
    const quote: Quote = {
      tokenIn: WETH, tokenOut: USDC, amountIn: 1000n, amountOut: 2_000_000n,
      fee: 3000, gasEstimate: 100000n, source: "quoter-v2",
    };
    const swap = await buildSwapCalldata(quote, ADDRESSES.USDC, 50, false);
    expect(swap.dryRun).toBe(true);
    expect(swap.deadline).toBeGreaterThanOrEqual(before + 20 * 60 - 2);
    expect(swap.deadline).toBeLessThanOrEqual(before + 20 * 60 + 2);
  });
});

describe("F4 approve receipt check", () => {
  // Wiring note: executeSwap routes BOTH the approve receipt and the swap
  // receipt through assertReceiptOk (verified by reading the code — no
  // live approve test exists, that stays uncovered).
  it("assertReceiptOk throws on a null receipt or a failed status", () => {
    expect(() => assertReceiptOk(null, "approve")).toThrow(/failed \(status undefined\)/);
    expect(() => assertReceiptOk({ status: 0 } as never, "approve")).toThrow(/failed \(status 0\)/);
  });

  it("assertReceiptOk passes a successful receipt", () => {
    expect(() => assertReceiptOk({ status: 1 } as never, "approve")).not.toThrow();
  });
});

describe("F5 dry-run recipient placeholder", () => {
  const quote: Quote = {
    tokenIn: WETH, tokenOut: USDC, amountIn: 1000n, amountOut: 2_000_000n,
    fee: 3000, gasEstimate: 100000n, source: "quoter-v2",
  };
  const ZERO = "0x0000000000000000000000000000000000000000";

  it("flags the zero-address recipient as a placeholder", async () => {
    const swap = await buildSwapCalldata(quote, ZERO, 50, true);
    expect(swap.recipient).toBe(ZERO);
    expect(swap.recipientIsPlaceholder).toBe(true);
  });

  it("does not flag a real recipient", async () => {
    const swap = await buildSwapCalldata(quote, ADDRESSES.USDC, 50, false);
    expect(swap.recipient).toBe(ADDRESSES.USDC);
    expect(swap.recipientIsPlaceholder).toBe(false);
  });
});

describe("F6 quote failures readable", () => {
  const fakeProvider = {} as Parameters<typeof quoteBestFeeDetailed>[0];
  const failingQuoteFn = async (_p: unknown, _i: string, _o: string, _a: bigint, fee: number): Promise<Quote> => {
    throw new Error(`no pool for fee ${fee}`);
  };

  it("collects the per-tier failure reason when all tiers fail", async () => {
    const r = await quoteBestFeeDetailed(fakeProvider, WETH, USDC, 1000n, failingQuoteFn as never);
    expect(r.quote).toBeNull();
    expect(r.failures).toHaveLength(3);
    expect(r.failures.map((f) => f.fee)).toEqual([500, 3000, 10000]);
    expect(r.failures[0].error).toMatch(/no pool for fee 500/);
  });

  it("returns the best quote and only the failed tiers as failures", async () => {
    const mixed = async (_p: unknown, _i: string, _o: string, a: bigint, fee: number): Promise<Quote> => {
      if (fee === 500) return { tokenIn: WETH, tokenOut: USDC, amountIn: a, amountOut: 100n, fee, gasEstimate: 1n, source: "quoter-v2" };
      throw new Error(`no pool for fee ${fee}`);
    };
    const r = await quoteBestFeeDetailed(fakeProvider, WETH, USDC, 1000n, mixed as never);
    expect(r.quote?.amountOut).toBe(100n);
    expect(r.failures.map((f) => f.fee)).toEqual([3000, 10000]);
  });

  it("formatQuoteFailures renders one line per tier, empty when nothing failed", () => {
    expect(formatQuoteFailures([])).toBe("");
    const out = formatQuoteFailures([
      { tokenIn: WETH, tokenOut: USDC, amountIn: 1n, fee: 500, error: "no pool" },
      { tokenIn: WETH, tokenOut: USDC, amountIn: 1n, fee: 3000, error: "revert" },
    ]);
    expect(out).toContain("fee 500: no pool");
    expect(out).toContain("fee 3000: revert");
  });
});

describe("F7 CLI amount validation", () => {
  it("parses plain positive decimals", () => {
    expect(parseAmountEth("0.1")).toBe(100_000_000_000_000_000n);
    expect(parseAmountEth("1.5")).toBe(1_500_000_000_000_000_000n);
    expect(parseAmountEth("  0.25 ")).toBe(250_000_000_000_000_000n);
  });

  it("rejects non-numeric, negative and empty input with a friendly error", () => {
    for (const bad of ["abc", "-1", "", "1e3", "0.1 WETH"]) {
      expect(() => parseAmountEth(bad)).toThrow(/Invalid --amount/);
    }
  });
});

describe("F8 symbolOf (case-insensitive lookup)", () => {
  it("resolves lowercase addresses to their symbols", () => {
    expect(symbolOf(USDC.toLowerCase())).toBe("USDC");
    expect(symbolOf(DAI.toLowerCase())).toBe("DAI");
    expect(symbolOf(WETH.toLowerCase())).toBe("WETH");
  });

  it("still resolves checksummed addresses", () => {
    expect(symbolOf(USDC)).toBe("USDC");
  });

  it("falls back to an address prefix for unknown or invalid input", () => {
    expect(symbolOf("0x000000000000000000000000000000000000dead")).toBe("0x00000000");
    expect(symbolOf("not-an-address")).toBe("not-an-add");
  });
});

describe("R1 quote CLI shows per-tier failure reasons", () => {
  // End-to-end wiring check: runs the real `quote` command against a
  // refused loopback RPC (no real network — connection is refused
  // locally, so every tier fails fast). Before the R1 fix this printed
  // only "NO QUOTE"; now the per-tier reasons must be visible.
  // Note: ethers keeps retrying network detection against a dead RPC,
  // so the child never exits on its own — we kill it once the final
  // output line ("Uniswap API:") has been printed.
  it("prints NO QUOTE with fee-tier reasons when all tiers fail", async () => {
    const repoRoot = new URL("..", import.meta.url).pathname;
    const stdout = await new Promise<string>((resolve, reject) => {
      const child = spawn("node_modules/.bin/tsx", ["agent/cli.ts", "quote", "--amount", "0.1"], {
        cwd: repoRoot,
        env: { ...process.env, SEPOLIA_RPC_URL: "http://127.0.0.1:9" },
      });
      let out = "";
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error(`timed out waiting for quote output; got so far:\n${out}`));
      }, 30000);
      child.stdout.on("data", (d: Buffer) => {
        out += d.toString();
        if (out.includes("Uniswap API:")) {
          clearTimeout(timer);
          child.kill();
          resolve(out);
        }
      });
      child.stderr.on("data", (d: Buffer) => {
        out += d.toString();
      });
      child.on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        reject(new Error(`quote CLI exited (code ${code}) before printing the API line; got:\n${out}`));
      });
    });
    expect(stdout).toMatch(/NO QUOTE/);
    expect(stdout).toMatch(/fee 500:/);
    expect(stdout).toMatch(/fee 3000:/);
    expect(stdout).toMatch(/fee 10000:/);
  }, 30000);
});

describe("R2 executeSwap deadline is required", () => {
  const mockSepoliaProvider = {
    getNetwork: async () => ({ chainId: 11155111n }),
  } as unknown as Parameters<typeof executeSwap>[0];
  const quote: Quote = {
    tokenIn: WETH, tokenOut: USDC, amountIn: 1000n, amountOut: 2_000_000n,
    fee: 3000, gasEstimate: 100000n, source: "quoter-v2",
  };

  it("assertDeadlineValid throws on a missing or invalid deadline", () => {
    expect(() => assertDeadlineValid(undefined as never)).toThrow(/deadline missing/);
    expect(() => assertDeadlineValid(NaN)).toThrow(/deadline missing/);
  });

  it("executeSwap without a deadline throws before any chain interaction", async () => {
    await expect(
      executeSwap(mockSepoliaProvider, {} as never, quote, 50, undefined as never),
    ).rejects.toThrow(/deadline missing/);
  });

  it("executeSwap with a stale deadline throws before any chain interaction", async () => {
    const stale = Math.floor(Date.now() / 1000) - 60;
    await expect(
      executeSwap(mockSepoliaProvider, {} as never, quote, 50, stale),
    ).rejects.toThrow(/deadline expired/);
  });
});
