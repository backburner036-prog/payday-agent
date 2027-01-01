// Edge-case unit tests — pure logic + mocked fetch, no network, no wallet.
// Covers the optional Uniswap API client (fetch is stubbed at the boundary),
// plan/policy validation branches, amount parsing overflow, quote-tier
// selection, and amount formatting. Run: npm test
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADDRESSES } from "../agent/addresses.js";
import { parseAmountEth } from "../agent/amount.js";
import { formatAmount } from "../agent/payday.js";
import { BadPlanError, defaultPlan, splitAmount, validatePlan } from "../agent/plan.js";
import { amountOutMinimum, checkSlice, DEFAULT_POLICY } from "../agent/policy.js";
import { quoteBestFeeDetailed, type Quote } from "../agent/quote.js";
import { apiKeyPresent, apiQuote } from "../agent/uniswap-api.js";

const WETH = ADDRESSES.WETH;
const USDC = ADDRESSES.USDC;
const DAI = ADDRESSES.DAI;
const policy = { ...DEFAULT_POLICY, allowlist: [WETH, USDC, DAI] };

describe("uniswap-api (optional path, fetch mocked)", () => {
  const originalKey = process.env.UNISWAP_API_KEY;

  beforeEach(() => {
    delete process.env.UNISWAP_API_KEY;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalKey === undefined) delete process.env.UNISWAP_API_KEY;
    else process.env.UNISWAP_API_KEY = originalKey;
  });

  it("reports no key and returns null without calling fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(apiKeyPresent()).toBe(false);
    await expect(
      apiQuote({ tokenIn: WETH, tokenOut: USDC, amountIn: "1000" }),
    ).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts an EXACT_INPUT quote with the key and default Sepolia chainId", async () => {
    process.env.UNISWAP_API_KEY = "test-key-not-a-secret";
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ quote: { amountOut: "123456" }, route: ["v3"] }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    expect(apiKeyPresent()).toBe(true);
    const result = await apiQuote({ tokenIn: WETH, tokenOut: USDC, amountIn: "1000" });

    expect(result).toEqual({ amountOut: "123456", route: ["v3"], source: "uniswap-api" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.uniswap.org/v1/quote");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("test-key-not-a-secret");
    expect(JSON.parse(init.body as string)).toEqual({
      tokenIn: WETH,
      tokenOut: USDC,
      amount: "1000",
      type: "EXACT_INPUT",
      chainId: 11155111,
    });
  });

  it("honours an explicit chainId and a missing route field", async () => {
    process.env.UNISWAP_API_KEY = "test-key-not-a-secret";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ quote: { amountOut: "7" } }),
      })),
    );
    const result = await apiQuote({ tokenIn: WETH, tokenOut: DAI, amountIn: "5", chainId: 1 });
    expect(result?.amountOut).toBe("7");
    expect(result?.route).toBeUndefined();
  });

  it("throws with the HTTP status and body on an API error", async () => {
    process.env.UNISWAP_API_KEY = "test-key-not-a-secret";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 403,
        json: async () => ({ errorCode: "ACCESS_DENIED" }),
      })),
    );
    await expect(apiQuote({ tokenIn: WETH, tokenOut: USDC, amountIn: "1" })).rejects.toThrow(
      /HTTP 403.*ACCESS_DENIED/,
    );
  });

  it("throws on a non-JSON error body instead of crashing in the parser", async () => {
    process.env.UNISWAP_API_KEY = "test-key-not-a-secret";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 502,
        json: async () => {
          throw new Error("not json");
        },
      })),
    );
    await expect(apiQuote({ tokenIn: WETH, tokenOut: USDC, amountIn: "1" })).rejects.toThrow(
      /HTTP 502/,
    );
  });

  it("throws when a 200 body has no quote.amountOut", async () => {
    process.env.UNISWAP_API_KEY = "test-key-not-a-secret";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ quote: {} }) })),
    );
    await expect(apiQuote({ tokenIn: WETH, tokenOut: USDC, amountIn: "1" })).rejects.toThrow(
      /unexpected body/,
    );
  });
});

describe("validatePlan branches", () => {
  it("rejects a plan with no buckets", () => {
    expect(() => validatePlan({ inputToken: WETH, buckets: [] })).toThrow(/no buckets/);
    expect(() =>
      validatePlan({ inputToken: WETH, buckets: undefined as never }),
    ).toThrow(BadPlanError);
  });

  it("rejects a malformed input token address", () => {
    expect(() =>
      validatePlan({
        inputToken: "0x123",
        buckets: [{ name: "a", bps: 10000, targetToken: USDC }],
      }),
    ).toThrow(/bad input token/);
  });

  it("rejects zero, negative and non-integer bps", () => {
    for (const bps of [0, -100, 3333.5]) {
      expect(() =>
        validatePlan({
          inputToken: WETH,
          buckets: [{ name: "a", bps, targetToken: USDC }],
        }),
      ).toThrow(/invalid bps/);
    }
  });

  it("rejects a malformed bucket target token", () => {
    expect(() =>
      validatePlan({
        inputToken: WETH,
        buckets: [{ name: "a", bps: 10000, targetToken: "USDC" }],
      }),
    ).toThrow(/bad target token/);
  });

  it("accepts a single-bucket 100% plan and marks it hold when target == input", () => {
    const plan = {
      inputToken: WETH,
      buckets: [{ name: "all", bps: 10000, targetToken: WETH.toLowerCase() }],
    };
    expect(() => validatePlan(plan)).not.toThrow();
    const slices = splitAmount(plan, 42n);
    expect(slices).toHaveLength(1);
    expect(slices[0].amountIn).toBe(42n);
    expect(slices[0].isHold).toBe(true);
  });

  it("defaultPlan wires needs/savings/fun to the given tokens", () => {
    const plan = defaultPlan(WETH, USDC, DAI);
    expect(plan.inputToken).toBe(WETH);
    expect(plan.buckets.map((b) => [b.name, b.bps, b.targetToken])).toEqual([
      ["needs", 5000, USDC],
      ["savings", 3000, DAI],
      ["fun", 2000, WETH],
    ]);
  });
});

describe("policy branches not covered elsewhere", () => {
  it("blocks a zero amount before any other check", () => {
    const v = checkSlice(policy, WETH, USDC, 0n, 100n, 100n);
    expect(v).toEqual({ ok: false, reason: "amount is zero" });
  });

  it("blocks an input token that is not on the allowlist", () => {
    const evil = "0x000000000000000000000000000000000000dead";
    const v = checkSlice(policy, evil, USDC, 1000n, 1000n, 1000n);
    expect(v.ok).toBe(false);
    expect((v as { reason: string }).reason).toMatch(/input token .* not on allowlist/);
  });

  it("allowlist matching is case-insensitive", () => {
    const v = checkSlice(policy, WETH.toLowerCase(), USDC.toLowerCase(), 1000n, 1000n, 1000n);
    expect(v.ok).toBe(true);
  });

  it("null quote / null expected skips the zero and slippage guards", () => {
    expect(checkSlice(policy, WETH, USDC, 1000n, null, null).ok).toBe(true);
    expect(checkSlice(policy, WETH, USDC, 1000n, 1000n, null).ok).toBe(true);
    expect(checkSlice(policy, WETH, USDC, 1000n, null, 1000n).ok).toBe(true);
  });

  it("a quote above expected (favourable move) is allowed", () => {
    expect(checkSlice(policy, WETH, USDC, 1000n, 1_010_000n, 1_000_000n).ok).toBe(true);
  });

  it("amountOutMinimum rejects negative slippage and allows 100%", () => {
    expect(() => amountOutMinimum(100n, -1)).toThrow(/out of range/);
    expect(amountOutMinimum(100n, 10_000)).toBe(0n);
  });
});

describe("parseAmountEth branches", () => {
  it("accepts leading-dot and trailing-dot decimals", () => {
    expect(parseAmountEth(".5")).toBe(500_000_000_000_000_000n);
    expect(parseAmountEth("2.")).toBe(2_000_000_000_000_000_000n);
    expect(parseAmountEth("0")).toBe(0n);
  });

  it("rejects more than 18 decimal places with the friendly error", () => {
    expect(() => parseAmountEth("0.1234567890123456789")).toThrow(/Invalid --amount/);
  });
});

describe("quoteBestFeeDetailed selection", () => {
  const fakeProvider = {} as Parameters<typeof quoteBestFeeDetailed>[0];
  const quoteFor = (fee: number, amountOut: bigint): Quote => ({
    tokenIn: WETH,
    tokenOut: USDC,
    amountIn: 1000n,
    amountOut,
    fee,
    gasEstimate: 1n,
    source: "quoter-v2",
  });

  it("keeps the largest amountOut across tiers, not the first", async () => {
    const byFee: Record<number, bigint> = { 500: 100n, 3000: 300n, 10000: 200n };
    const fn = async (_p: unknown, _i: string, _o: string, _a: bigint, fee: number) =>
      quoteFor(fee, byFee[fee]);
    const r = await quoteBestFeeDetailed(fakeProvider, WETH, USDC, 1000n, fn as never);
    expect(r.quote?.fee).toBe(3000);
    expect(r.quote?.amountOut).toBe(300n);
    expect(r.failures).toEqual([]);
  });

  it("stringifies non-Error rejection reasons", async () => {
    const fn = async () => {
      // eslint-disable-next-line no-throw-literal -- exercising the String(reason) path
      throw "rpc exploded";
    };
    const r = await quoteBestFeeDetailed(fakeProvider, WETH, USDC, 1000n, fn as never);
    expect(r.quote).toBeNull();
    expect(r.failures.map((f) => f.error)).toEqual([
      "rpc exploded",
      "rpc exploded",
      "rpc exploded",
    ]);
    expect(r.failures[0]).toMatchObject({ tokenIn: WETH, tokenOut: USDC, amountIn: 1000n });
  });
});

describe("formatAmount", () => {
  it("uses 6 decimals for USDC (any case) and 18 for everything else", () => {
    expect(formatAmount(2_500_000n, USDC)).toBe("2.5");
    expect(formatAmount(2_500_000n, USDC.toLowerCase())).toBe("2.5");
    expect(formatAmount(1_500_000_000_000_000_000n, DAI)).toBe("1.5");
    expect(formatAmount(0n, WETH)).toBe("0.0");
  });
});
