// Quote + executor tests with the chain boundary mocked.
// ethers' Contract/JsonRpcProvider are replaced by in-memory fakes, so no
// RPC is contacted, no wallet signs, and no transaction is ever sent.
// This exercises quoteSingleTier / quoteBestFee / getProvider and the full
// executeSwap control flow (allowance -> approve -> swap -> receipts).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADDRESSES } from "../agent/addresses.js";

const WETH = ADDRESSES.WETH;
const USDC = ADDRESSES.USDC;
const RECIPIENT = "0x000000000000000000000000000000000000bEEF";

type Receipt = { status: number; blockNumber: number } | null;

const chain = vi.hoisted(() => ({
  // fee tier -> amountOut, or an Error to throw from staticCall
  quoterByFee: new Map<number, bigint | Error>(),
  quoterCalls: [] as Array<Record<string, unknown>>,
  providerUrls: [] as string[],
  allowance: 0n,
  allowanceCalls: [] as Array<[string, string]>,
  approveCalls: [] as Array<[string, bigint]>,
  approveReceipt: { status: 1, blockNumber: 10 } as Receipt,
  swapCalls: [] as Array<Record<string, unknown>>,
  swapReceipt: { status: 1, blockNumber: 11 } as Receipt,
  swapHash: "0x" + "ab".repeat(32),
}));

vi.mock("ethers", () => {
  class FakeJsonRpcProvider {
    url: string;
    constructor(url: string) {
      this.url = url;
      chain.providerUrls.push(url);
    }
    async getNetwork() {
      return { chainId: 11155111n };
    }
  }

  class FakeContract {
    address: string;
    interface = {
      encodeFunctionData: (_name: string, args: unknown[]) =>
        "0x" + Buffer.from(JSON.stringify(args, (_k, v) => (typeof v === "bigint" ? v.toString() : v))).toString("hex"),
    };
    quoteExactInputSingle = {
      staticCall: async (params: { fee: number }) => {
        chain.quoterCalls.push({ ...params });
        const outcome = chain.quoterByFee.get(params.fee);
        if (outcome === undefined) throw new Error(`no pool for fee ${params.fee}`);
        if (outcome instanceof Error) throw outcome;
        return [outcome, 0n, 0, 123_456n];
      },
    };

    constructor(address: string) {
      this.address = address;
    }

    async allowance(owner: string, spender: string): Promise<bigint> {
      chain.allowanceCalls.push([owner, spender]);
      return chain.allowance;
    }

    async approve(spender: string, amount: bigint) {
      chain.approveCalls.push([spender, amount]);
      return { hash: "0x" + "cd".repeat(32), wait: async () => chain.approveReceipt };
    }

    async exactInputSingle(params: Record<string, unknown>) {
      chain.swapCalls.push({ ...params });
      return { hash: chain.swapHash, wait: async () => chain.swapReceipt };
    }
  }

  class FakeWallet {
    address = RECIPIENT;
    async getAddress() {
      return RECIPIENT;
    }
  }

  return {
    Contract: FakeContract,
    JsonRpcProvider: FakeJsonRpcProvider,
    Wallet: FakeWallet,
  };
});

import { executeSwap } from "../agent/executor.js";
import { getProvider, quoteBestFee, quoteSingleTier, type Quote } from "../agent/quote.js";

const quote: Quote = {
  tokenIn: WETH,
  tokenOut: USDC,
  amountIn: 1000n,
  amountOut: 2_000_000n,
  fee: 3000,
  gasEstimate: 100_000n,
  source: "quoter-v2",
};

const sepoliaProvider = {
  getNetwork: async () => ({ chainId: 11155111n }),
} as unknown as Parameters<typeof executeSwap>[0];

const signer = {
  getAddress: async () => RECIPIENT,
} as unknown as Parameters<typeof executeSwap>[1];

const futureDeadline = () => Math.floor(Date.now() / 1000) + 600;

beforeEach(() => {
  chain.quoterByFee.clear();
  chain.quoterCalls.length = 0;
  chain.providerUrls.length = 0;
  chain.allowance = 0n;
  chain.allowanceCalls.length = 0;
  chain.approveCalls.length = 0;
  chain.approveReceipt = { status: 1, blockNumber: 10 };
  chain.swapCalls.length = 0;
  chain.swapReceipt = { status: 1, blockNumber: 11 };
});

describe("getProvider", () => {
  it("builds a provider for the given RPC URL", () => {
    const provider = getProvider("http://127.0.0.1:8545");
    expect(provider).toBeDefined();
    expect(chain.providerUrls).toEqual(["http://127.0.0.1:8545"]);
  });

  it("defaults to the Sepolia RPC URL", () => {
    getProvider();
    expect(chain.providerUrls[0]).toMatch(/sepolia/);
  });
});

describe("quoteSingleTier (QuoterV2 staticCall mocked)", () => {
  it("maps the staticCall tuple into a Quote and passes sqrtPriceLimitX96=0", async () => {
    chain.quoterByFee.set(3000, 2_500_000n);
    const provider = getProvider("http://127.0.0.1:8545");
    const q = await quoteSingleTier(provider, WETH, USDC, 1000n, 3000);
    expect(q).toEqual({
      tokenIn: WETH,
      tokenOut: USDC,
      amountIn: 1000n,
      amountOut: 2_500_000n,
      fee: 3000,
      gasEstimate: 123_456n,
      source: "quoter-v2",
    });
    expect(chain.quoterCalls).toEqual([
      { tokenIn: WETH, tokenOut: USDC, amountIn: 1000n, fee: 3000, sqrtPriceLimitX96: 0n },
    ]);
  });

  it("propagates a quoter revert (no pool / no liquidity)", async () => {
    chain.quoterByFee.set(500, new Error("execution reverted"));
    const provider = getProvider("http://127.0.0.1:8545");
    await expect(quoteSingleTier(provider, WETH, USDC, 1000n, 500)).rejects.toThrow(
      /execution reverted/,
    );
  });
});

describe("quoteBestFee (wrapper over all tiers)", () => {
  it("returns the best tier quote", async () => {
    chain.quoterByFee.set(500, 100n);
    chain.quoterByFee.set(3000, 300n);
    // 10000 tier absent -> throws, must be skipped not fatal
    const provider = getProvider("http://127.0.0.1:8545");
    const q = await quoteBestFee(provider, WETH, USDC, 1000n);
    expect(q?.fee).toBe(3000);
    expect(q?.amountOut).toBe(300n);
    expect(chain.quoterCalls.map((c) => c.fee)).toEqual([500, 3000, 10000]);
  });

  it("returns null when no tier quotes", async () => {
    const provider = getProvider("http://127.0.0.1:8545");
    await expect(quoteBestFee(provider, WETH, USDC, 1000n)).resolves.toBeNull();
  });
});

describe("executeSwap (signer + contracts mocked, nothing sent)", () => {
  it("skips approve when allowance already covers amountIn", async () => {
    chain.allowance = 1000n;
    const result = await executeSwap(sepoliaProvider, signer, quote, 50, futureDeadline());
    expect(chain.allowanceCalls).toEqual([[RECIPIENT, ADDRESSES.SWAP_ROUTER_02]]);
    expect(chain.approveCalls).toEqual([]);
    expect(chain.swapCalls).toHaveLength(1);
    expect(chain.swapCalls[0]).toMatchObject({
      tokenIn: WETH,
      tokenOut: USDC,
      fee: 3000,
      recipient: RECIPIENT,
      amountIn: 1000n,
      // 0.5% slippage floor on 2_000_000
      amountOutMinimum: 1_990_000n,
      sqrtPriceLimitX96: 0n,
    });
    expect(result).toEqual({
      tokenIn: WETH,
      tokenOut: USDC,
      amountIn: 1000n,
      amountOut: 2_000_000n,
      fee: 3000,
      txHash: chain.swapHash,
      blockNumber: 11,
    });
  });

  it("approves exactly amountIn first when allowance is insufficient", async () => {
    chain.allowance = 999n;
    const result = await executeSwap(sepoliaProvider, signer, quote, 0, futureDeadline());
    expect(chain.approveCalls).toEqual([[ADDRESSES.SWAP_ROUTER_02, 1000n]]);
    expect(chain.swapCalls[0].amountOutMinimum).toBe(2_000_000n); // 0 bps slippage
    expect(result.blockNumber).toBe(11);
  });

  it("aborts before the swap when the approve receipt failed", async () => {
    chain.allowance = 0n;
    chain.approveReceipt = { status: 0, blockNumber: 10 };
    await expect(
      executeSwap(sepoliaProvider, signer, quote, 50, futureDeadline()),
    ).rejects.toThrow(/approve .* failed \(status 0\)/);
    expect(chain.swapCalls).toEqual([]);
  });

  it("throws when the swap receipt is null or failed", async () => {
    chain.allowance = 1000n;
    chain.swapReceipt = null;
    await expect(
      executeSwap(sepoliaProvider, signer, quote, 50, futureDeadline()),
    ).rejects.toThrow(/swap tx .* failed \(status undefined\)/);

    chain.swapReceipt = { status: 0, blockNumber: 12 };
    await expect(
      executeSwap(sepoliaProvider, signer, quote, 50, futureDeadline()),
    ).rejects.toThrow(/failed \(status 0\)/);
  });

  it("refuses on a non-Sepolia provider before touching allowance", async () => {
    const mainnetProvider = {
      getNetwork: async () => ({ chainId: 1n }),
    } as unknown as Parameters<typeof executeSwap>[0];
    await expect(
      executeSwap(mainnetProvider, signer, quote, 50, futureDeadline()),
    ).rejects.toThrow(/chain mismatch/);
    expect(chain.allowanceCalls).toEqual([]);
    expect(chain.swapCalls).toEqual([]);
  });
});
