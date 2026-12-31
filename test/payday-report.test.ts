// Report-shape tests for runPayday — pure logic, no network.
// The quote layer is mocked so the dry-run report can be asserted
// end to end: serialized fields must use *Address names
// (inputAddress/targetAddress/addressIn/addressOut), never the
// internal tokenIn/tokenOut names. Run: npm test
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADDRESSES } from "../agent/addresses.js";
import { runPayday } from "../agent/payday.js";
import { quoteBestFeeDetailed, type Quote, type QuoteError } from "../agent/quote.js";

vi.mock("../agent/quote.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../agent/quote.js")>();
  return {
    ...actual,
    getProvider: vi.fn(() => ({})),
    quoteBestFeeDetailed: vi.fn(),
  };
});

const mockQuote = vi.mocked(quoteBestFeeDetailed);

function fakeQuote(tokenOut: string, amountIn: bigint): Quote {
  return {
    tokenIn: ADDRESSES.WETH,
    tokenOut,
    amountIn,
    amountOut: 2_000_000n,
    fee: 3000,
    gasEstimate: 100_000n,
    source: "quoter-v2",
  };
}

function fakeFailure(tokenOut: string, amountIn: bigint): QuoteError {
  return {
    tokenIn: ADDRESSES.WETH,
    tokenOut,
    amountIn,
    fee: 500,
    error: "no pool for fee 500",
  };
}

describe("runPayday dry-run report (address field names)", () => {
  beforeEach(() => {
    mockQuote.mockReset();
  });

  it("serializes quote, failure and execution with *Address fields", async () => {
    mockQuote.mockImplementation(async (_provider, _tokenIn, tokenOut, amountIn) => ({
      quote: fakeQuote(tokenOut, amountIn),
      failures: [fakeFailure(tokenOut, amountIn)],
    }));

    const report = await runPayday("0.1");

    expect(report.dryRun).toBe(true);
    expect(report.inputAddress).toBe(ADDRESSES.WETH);
    expect(report.summary).toEqual({
      swapsQuoted: 2,
      swapsBlocked: 0,
      holds: 1,
      executed: 0,
    });

    const [needs, wants, fun] = report.slices;
    expect(needs.targetAddress).toBe(ADDRESSES.USDC);
    expect(needs.quote?.addressIn).toBe(ADDRESSES.WETH);
    expect(needs.quote?.addressOut).toBe(ADDRESSES.USDC);
    expect(needs.quote).not.toHaveProperty("tokenIn");
    expect(needs.quote).not.toHaveProperty("tokenOut");
    expect(needs.quoteFailures?.[0].addressIn).toBe(ADDRESSES.WETH);
    expect(needs.quoteFailures?.[0].addressOut).toBe(ADDRESSES.USDC);
    expect(needs.quoteFailures?.[0]).not.toHaveProperty("tokenIn");
    expect(needs.execution).toMatchObject({
      addressIn: ADDRESSES.WETH,
      addressOut: ADDRESSES.USDC,
      dryRun: true,
      recipientIsPlaceholder: true,
    });
    expect(needs.execution).not.toHaveProperty("tokenIn");
    expect(wants.targetAddress).toBe(ADDRESSES.DAI);
    expect(fun.isHold).toBe(true);
    expect(fun.execution).toEqual({
      skipped: true,
      reason: "hold bucket — no swap needed",
    });
  });

  it("reports per-tier failures with *Address fields when no tier quotes", async () => {
    mockQuote.mockImplementation(async (_provider, _tokenIn, tokenOut, amountIn) => ({
      quote: null,
      failures: [fakeFailure(tokenOut, amountIn)],
    }));

    const report = await runPayday("0.1");

    expect(report.summary.swapsQuoted).toBe(0);
    expect(report.summary.swapsBlocked).toBe(2);
    const [needs] = report.slices;
    expect(needs.quote).toBeNull();
    expect(needs.quoteError).toMatch(/no Uniswap V3 pool quoted/);
    expect(needs.quoteError).toMatch(/fee 500: no pool for fee 500/);
    expect(needs.quoteFailures?.[0].addressOut).toBe(ADDRESSES.USDC);
    expect(needs.execution).toMatchObject({ skipped: true });
  });
});
