// runPayday orchestration branches with every external boundary mocked:
// the quote layer, the executor, and the ethers Wallet. No RPC is contacted,
// no real key exists (the fake Wallet ignores its constructor argument),
// and no transaction is sent. Covers the live-execution wiring, the
// fail-closed no-key path, quote-throw handling, and policy-blocked slices.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADDRESSES } from "../agent/addresses.js";

const WETH = ADDRESSES.WETH;
const USDC = ADDRESSES.USDC;
const DAI = ADDRESSES.DAI;
const FAKE_SIGNER = "0x000000000000000000000000000000000000bEEF";

const mocks = vi.hoisted(() => ({
  quoteBestFeeDetailed: vi.fn(),
  getProvider: vi.fn(() => ({ fakeProvider: true })),
  verifyChainId: vi.fn(async () => 11155111),
  buildSwapCalldata: vi.fn(),
  executeSwap: vi.fn(),
  walletKeys: [] as string[],
}));

vi.mock("../agent/quote.js", () => ({
  getProvider: mocks.getProvider,
  quoteBestFeeDetailed: mocks.quoteBestFeeDetailed,
  formatQuoteFailures: (failures: Array<{ fee: number; error: string }>) =>
    failures.map((f) => `fee ${f.fee}: ${f.error}`).join("; "),
}));

vi.mock("../agent/executor.js", () => ({
  verifyChainId: mocks.verifyChainId,
  buildSwapCalldata: mocks.buildSwapCalldata,
  executeSwap: mocks.executeSwap,
}));

vi.mock("ethers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ethers")>();
  class FakeWallet {
    address = FAKE_SIGNER;
    constructor(key: string) {
      mocks.walletKeys.push(key);
    }
    async getAddress() {
      return FAKE_SIGNER;
    }
  }
  return { ...actual, Wallet: FakeWallet };
});

import { runPayday } from "../agent/payday.js";
import type { Quote } from "../agent/quote.js";

function fakeQuote(tokenOut: string, amountIn: bigint, amountOut = 2_000_000n): Quote {
  return {
    tokenIn: WETH,
    tokenOut,
    amountIn,
    amountOut,
    fee: 3000,
    gasEstimate: 100_000n,
    source: "quoter-v2",
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.walletKeys.length = 0;
  mocks.getProvider.mockReturnValue({ fakeProvider: true });
  mocks.verifyChainId.mockResolvedValue(11155111);
  mocks.quoteBestFeeDetailed.mockImplementation(
    async (_provider: unknown, _tokenIn: string, tokenOut: string, amountIn: bigint) => ({
      quote: fakeQuote(tokenOut, amountIn),
      failures: [],
    }),
  );
  mocks.buildSwapCalldata.mockImplementation(
    async (quote: Quote, recipient: string, _bps: number, isPlaceholder: boolean) => ({
      dryRun: true,
      tokenIn: quote.tokenIn,
      tokenOut: quote.tokenOut,
      amountIn: quote.amountIn,
      amountOut: quote.amountOut,
      amountOutMinimum: quote.amountOut,
      fee: quote.fee,
      router: ADDRESSES.SWAP_ROUTER_02,
      calldata: "0xdeadbeef",
      recipient,
      recipientIsPlaceholder: isPlaceholder,
      deadline: 1_900_000_000,
    }),
  );
  mocks.executeSwap.mockImplementation(
    async (_provider: unknown, _signer: unknown, quote: Quote) => ({
      tokenIn: quote.tokenIn,
      tokenOut: quote.tokenOut,
      amountIn: quote.amountIn,
      amountOut: quote.amountOut,
      fee: quote.fee,
      txHash: "0x" + "ab".repeat(32),
      blockNumber: 42,
    }),
  );
});

describe("runPayday live wiring (all boundaries mocked)", () => {
  it("executes both swap slices when execute + dryRun=false + key are all present", async () => {
    const before = Math.floor(Date.now() / 1000);
    const report = await runPayday("0.1", {
      execute: true,
      privateKey: "fake-key-for-fake-wallet",
      policy: { dryRun: false },
      trigger: "test",
    });

    expect(report.dryRun).toBe(false);
    expect(report.summary).toEqual({ swapsQuoted: 2, swapsBlocked: 0, holds: 1, executed: 2 });
    // Chain is verified before any quote/swap, exactly once up front.
    expect(mocks.verifyChainId).toHaveBeenCalledTimes(1);
    expect(mocks.walletKeys).toEqual(["fake-key-for-fake-wallet"]);
    expect(mocks.buildSwapCalldata).not.toHaveBeenCalled();
    expect(mocks.executeSwap).toHaveBeenCalledTimes(2);
    // Each executeSwap call carries a quote-time deadline ~20 min out.
    for (const call of mocks.executeSwap.mock.calls) {
      const deadline = call[4] as number;
      expect(deadline).toBeGreaterThanOrEqual(before + 20 * 60 - 2);
      expect(deadline).toBeLessThanOrEqual(before + 20 * 60 + 5);
      expect(call[3]).toBe(50); // default maxSlippageBps
    }
    const [needs, , fun] = report.slices;
    expect(needs.execution).toMatchObject({
      addressIn: WETH,
      addressOut: USDC,
      blockNumber: 42,
    });
    expect(needs.execution).not.toHaveProperty("tokenIn");
    expect(fun.execution).toEqual({ skipped: true, reason: "hold bucket — no swap needed" });
  });

  it("fails closed when execution is requested without a private key", async () => {
    await expect(
      runPayday("0.1", { execute: true, policy: { dryRun: false } }),
    ).rejects.toThrow(/no private key provided/);
    expect(mocks.verifyChainId).not.toHaveBeenCalled();
    expect(mocks.executeSwap).not.toHaveBeenCalled();
  });

  it("stays dry-run when execute=true but policy dryRun is still on", async () => {
    const report = await runPayday("0.1", {
      execute: true,
      privateKey: "fake-key-for-fake-wallet",
      // policy.dryRun defaults to true
    });
    expect(report.dryRun).toBe(true);
    expect(report.summary.executed).toBe(0);
    expect(mocks.verifyChainId).not.toHaveBeenCalled();
    expect(mocks.executeSwap).not.toHaveBeenCalled();
    expect(mocks.buildSwapCalldata).toHaveBeenCalledTimes(2);
    // No signer in dry-run: placeholder zero recipient, flagged as such.
    for (const call of mocks.buildSwapCalldata.mock.calls) {
      expect(call[1]).toBe("0x0000000000000000000000000000000000000000");
      expect(call[3]).toBe(true);
    }
  });

  it("stays dry-run when policy dryRun=false but execute is not set", async () => {
    const report = await runPayday("0.1", { policy: { dryRun: false } });
    expect(report.dryRun).toBe(true);
    expect(mocks.executeSwap).not.toHaveBeenCalled();
  });
});

describe("runPayday failure branches", () => {
  it("records a thrown quote error (Error and non-Error) and blocks the slice", async () => {
    mocks.quoteBestFeeDetailed
      .mockRejectedValueOnce(new Error("rpc down"))
      // eslint-disable-next-line prefer-promise-reject-errors -- String(e) path
      .mockRejectedValueOnce("plain string failure");

    const report = await runPayday("0.1");

    expect(report.summary).toEqual({ swapsQuoted: 0, swapsBlocked: 2, holds: 1, executed: 0 });
    expect(report.slices[0].quote).toBeNull();
    expect(report.slices[0].quoteError).toBe("rpc down");
    expect(report.slices[0].policy).toEqual({ ok: false, reason: "rpc down" });
    expect(report.slices[0].execution).toEqual({ skipped: true, reason: "rpc down" });
    expect(report.slices[1].quoteError).toBe("plain string failure");
    expect(mocks.buildSwapCalldata).not.toHaveBeenCalled();
  });

  it("blocks slices over the per-tx cap even when a quote exists", async () => {
    // 2 WETH payday -> needs slice is 1 WETH, over the 0.5 WETH cap.
    const report = await runPayday("2");
    expect(report.summary.swapsQuoted).toBe(2);
    expect(report.summary.swapsBlocked).toBe(2);
    expect(report.slices[0].policy.ok).toBe(false);
    expect(report.slices[0].policy.reason).toMatch(/exceeds per-tx cap/);
    expect(report.slices[0].execution).toMatchObject({ skipped: true });
    expect(mocks.buildSwapCalldata).not.toHaveBeenCalled();
  });

  it("blocks a zero-output quote via policy", async () => {
    mocks.quoteBestFeeDetailed.mockImplementation(
      async (_p: unknown, _i: string, tokenOut: string, amountIn: bigint) => ({
        quote: fakeQuote(tokenOut, amountIn, 0n),
        failures: [],
      }),
    );
    const report = await runPayday("0.1");
    expect(report.summary.swapsBlocked).toBe(2);
    expect(report.slices[0].policy.reason).toMatch(/zero/);
    expect(mocks.buildSwapCalldata).not.toHaveBeenCalled();
  });

  it("honours a custom plan, rpcUrl and policy overrides", async () => {
    const report = await runPayday("0.2", {
      rpcUrl: "http://127.0.0.1:9999",
      plan: {
        inputToken: WETH,
        buckets: [
          { name: "all-in", bps: 8000, targetToken: DAI },
          { name: "keep", bps: 2000, targetToken: WETH },
        ],
      },
      policy: { maxSlippageBps: 25 },
    });
    expect(mocks.getProvider).toHaveBeenCalledWith("http://127.0.0.1:9999");
    expect(report.rpcUrl).toBe("http://127.0.0.1:9999");
    expect(report.amountInTotalHuman).toBe("0.2 WETH");
    expect(report.slices.map((s) => s.bucket)).toEqual(["all-in", "keep"]);
    expect(report.slices[0].targetSymbol).toBe("DAI");
    expect(mocks.buildSwapCalldata).toHaveBeenCalledTimes(1);
    expect(mocks.buildSwapCalldata.mock.calls[0][2]).toBe(25);
  });

  it("rejects a zero payday amount before quoting", async () => {
    await expect(runPayday("0")).rejects.toThrow(/must be > 0/);
    expect(mocks.quoteBestFeeDetailed).not.toHaveBeenCalled();
  });
});
