// CLI wiring tests — agent/cli.ts is imported in-process with its external
// boundaries mocked (quote layer, Uniswap API, runPayday, fs writes), so no
// RPC is contacted and nothing is sent. Each scenario sets process.argv/env
// and re-imports the module fresh, exactly like a new CLI invocation.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADDRESSES } from "../agent/addresses.js";

const WETH = ADDRESSES.WETH;
const USDC = ADDRESSES.USDC;
const DAI = ADDRESSES.DAI;

const mocks = vi.hoisted(() => ({
  getProvider: vi.fn(() => ({ fakeProvider: true })),
  quoteBestFeeDetailed: vi.fn(),
  apiKeyPresent: vi.fn(() => false),
  apiQuote: vi.fn(),
  runPayday: vi.fn(),
  writeFileSync: vi.fn(),
}));

vi.mock("../agent/quote.js", () => ({
  getProvider: mocks.getProvider,
  quoteBestFeeDetailed: mocks.quoteBestFeeDetailed,
  formatQuoteFailures: (failures: Array<{ fee: number; error: string }>) =>
    failures.map((f) => `fee ${f.fee}: ${f.error}`).join("; "),
}));

vi.mock("../agent/uniswap-api.js", () => ({
  apiKeyPresent: mocks.apiKeyPresent,
  apiQuote: mocks.apiQuote,
}));

vi.mock("../agent/payday.js", () => ({
  runPayday: mocks.runPayday,
}));

vi.mock("node:fs", () => ({
  writeFileSync: mocks.writeFileSync,
}));

const originalArgv = process.argv;
const originalExitCode = process.exitCode;
let logSpy: ReturnType<typeof vi.spyOn>;
let errorSpy: ReturnType<typeof vi.spyOn>;

function output(): string {
  return logSpy.mock.calls.map((c: unknown[]) => c.join(" ")).join("\n");
}
function errorOutput(): string {
  return errorSpy.mock.calls.map((c: unknown[]) => c.join(" ")).join("\n");
}

async function runCli(args: string[], env: Record<string, string | undefined> = {}): Promise<void> {
  process.argv = ["node", "agent/cli.ts", ...args];
  for (const key of ["PAYDAY_DRY_RUN", "PRIVATE_KEY", "SEPOLIA_RPC_URL", "UNISWAP_API_KEY"]) {
    delete process.env[key];
  }
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.resetModules();
  await import("../agent/cli.js");
}

beforeEach(() => {
  vi.clearAllMocks();
  process.exitCode = undefined;
  logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.getProvider.mockReturnValue({ fakeProvider: true });
  mocks.apiKeyPresent.mockReturnValue(false);
  mocks.runPayday.mockResolvedValue({
    dryRun: true,
    amountInTotal: 100_000_000_000_000_000n, // bigint: CLI must serialize it
    slices: [],
  });
  // Default quoter: USDC slice quotes, DAI slice has no pool.
  mocks.quoteBestFeeDetailed.mockImplementation(
    async (_provider: unknown, _tokenIn: string, tokenOut: string, amountIn: bigint) => {
      if (tokenOut === USDC) {
        return {
          quote: {
            tokenIn: WETH,
            tokenOut,
            amountIn,
            amountOut: 2_500_000n,
            fee: 3000,
            gasEstimate: 123_456n,
            source: "quoter-v2",
          },
          failures: [],
        };
      }
      return {
        quote: null,
        failures: [
          { tokenIn: WETH, tokenOut, amountIn, fee: 500, error: "no pool" },
          { tokenIn: WETH, tokenOut, amountIn, fee: 3000, error: "no liquidity" },
        ],
      };
    },
  );
});

afterEach(() => {
  logSpy.mockRestore();
  errorSpy.mockRestore();
  process.argv = originalArgv;
  process.exitCode = originalExitCode;
  delete process.env.PAYDAY_DRY_RUN;
  delete process.env.PRIVATE_KEY;
  delete process.env.SEPOLIA_RPC_URL;
});

describe("cli quote command", () => {
  it("prints quoted, no-quote (with tier reasons) and hold slices; skips API without a key", async () => {
    await runCli(["quote", "--amount", "0.1"]);
    const out = output();
    expect(out).toContain("Quoting 0.1 WETH split 50/30/20");
    expect(out).toContain("needs: 0.05 WETH -> 2.5 (fee 0.3%, gas est 123456)");
    expect(out).toContain("savings: NO QUOTE (no pool/liquidity) — fee 500: no pool; fee 3000: no liquidity");
    expect(out).toContain("fun: hold 0.02 WETH (no swap)");
    expect(out).toContain("Uniswap API: no UNISWAP_API_KEY set");
    expect(mocks.apiQuote).not.toHaveBeenCalled();
    expect(process.exitCode).toBeUndefined();
  });

  it("uses the default amount and env RPC URL when flags are absent", async () => {
    await runCli(["quote"], { SEPOLIA_RPC_URL: "http://127.0.0.1:8545" });
    expect(mocks.getProvider).toHaveBeenCalledWith("http://127.0.0.1:8545");
    expect(output()).toContain("Quoting 0.1 WETH");
  });

  it("prints the optional Uniswap API quote when a key is present", async () => {
    mocks.apiKeyPresent.mockReturnValue(true);
    mocks.apiQuote.mockResolvedValue({ amountOut: "999", source: "uniswap-api" });
    await runCli(["quote", "--amount", "0.1"]);
    expect(output()).toContain("Uniswap API quote (optional path): 999");
    expect(mocks.apiQuote).toHaveBeenCalledWith({
      tokenIn: WETH,
      tokenOut: USDC,
      amountIn: "50000000000000000",
    });
  });

  it("prints n/a when the API path returns null despite a key check passing", async () => {
    mocks.apiKeyPresent.mockReturnValue(true);
    mocks.apiQuote.mockResolvedValue(null);
    await runCli(["quote", "--amount", "0.1"]);
    expect(output()).toContain("Uniswap API quote (optional path): n/a");
  });

  it("reports an API failure without failing the on-chain quote", async () => {
    mocks.apiKeyPresent.mockReturnValue(true);
    mocks.apiQuote.mockRejectedValue(new Error("HTTP 403 ACCESS_DENIED"));
    await runCli(["quote", "--amount", "0.1"]);
    expect(output()).toContain(
      "Uniswap API quote failed (on-chain quote unaffected): HTTP 403 ACCESS_DENIED",
    );
    expect(process.exitCode).toBeUndefined();
  });

  it("prints NO QUOTE without reasons when there are no recorded failures", async () => {
    mocks.quoteBestFeeDetailed.mockResolvedValue({ quote: null, failures: [] });
    await runCli(["quote", "--amount", "0.1"]);
    expect(output()).toContain("needs: NO QUOTE (no pool/liquidity)");
    expect(output()).not.toContain("fee 500:");
  });

  it("formats a DAI (18-decimal) quote when that slice quotes", async () => {
    mocks.quoteBestFeeDetailed.mockImplementation(
      async (_p: unknown, _i: string, tokenOut: string, amountIn: bigint) => ({
        quote: {
          tokenIn: WETH,
          tokenOut,
          amountIn,
          amountOut: tokenOut === DAI ? 1_500_000_000_000_000_000n : 2_500_000n,
          fee: 500,
          gasEstimate: 1n,
          source: "quoter-v2",
        },
        failures: [],
      }),
    );
    await runCli(["quote", "--amount", "0.1"]);
    expect(output()).toContain("savings: 0.03 WETH -> 1.5 (fee 0.05%, gas est 1)");
  });
});

describe("cli payday command", () => {
  it("runs dry-run by default (no command) and prints the JSON report with bigints serialized", async () => {
    await runCli([]);
    expect(mocks.runPayday).toHaveBeenCalledWith("0.1", {
      execute: false,
      privateKey: undefined,
      policy: { dryRun: true },
      trigger: "cli-manual",
    });
    expect(output()).toContain('"amountInTotal": "100000000000000000"');
    expect(mocks.writeFileSync).not.toHaveBeenCalled();
    expect(process.exitCode).toBeUndefined();
  });

  it("writes the report to --out when given", async () => {
    await runCli(["payday", "--amount", "0.25", "--out", "/tmp/report.json"]);
    expect(mocks.runPayday).toHaveBeenCalledWith(
      "0.25",
      expect.objectContaining({ execute: false }),
    );
    expect(mocks.writeFileSync).toHaveBeenCalledTimes(1);
    const [path, contents] = mocks.writeFileSync.mock.calls[0] as [string, string];
    expect(path).toBe("/tmp/report.json");
    expect(JSON.parse(contents).amountInTotal).toBe("100000000000000000");
    expect(output()).toContain("Report written to /tmp/report.json");
  });

  it("refuses --execute while PAYDAY_DRY_RUN is not 0 (exit 2, nothing run)", async () => {
    await runCli(["payday", "--amount", "0.1", "--execute"]);
    expect(output()).toContain("REFUSED: --execute given but PAYDAY_DRY_RUN is not 0");
    expect(process.exitCode).toBe(2);
    expect(mocks.runPayday).not.toHaveBeenCalled();
  });

  it("passes execute + dryRun=false + key through when both opt-ins are present", async () => {
    await runCli(["payday", "--amount", "0.1", "--execute"], {
      PAYDAY_DRY_RUN: "0",
      PRIVATE_KEY: "fake-key-for-mocked-runpayday",
    });
    expect(mocks.runPayday).toHaveBeenCalledWith("0.1", {
      execute: true,
      privateKey: "fake-key-for-mocked-runpayday",
      policy: { dryRun: false },
      trigger: "cli-manual",
    });
    expect(process.exitCode).toBeUndefined();
  });

  it("treats any PAYDAY_DRY_RUN other than exactly '0' as dry-run", async () => {
    await runCli(["payday", "--execute"], { PAYDAY_DRY_RUN: "false" });
    expect(output()).toContain("REFUSED");
    expect(mocks.runPayday).not.toHaveBeenCalled();
  });
});

describe("cli error handling", () => {
  it("rejects an unknown command with usage and exit 2", async () => {
    await runCli(["frobnicate"]);
    expect(errorOutput()).toContain("Unknown command: frobnicate");
    expect(errorOutput()).toContain("Usage: payday");
    expect(process.exitCode).toBe(2);
  });

  it("prints one friendly line (no stack trace) for a bad --amount", async () => {
    await runCli(["payday", "--amount", "abc"]);
    expect(errorOutput()).toMatch(/^Error: Invalid --amount "abc"/);
    expect(errorOutput()).not.toContain("at ");
    expect(process.exitCode).toBe(2);
    expect(mocks.runPayday).not.toHaveBeenCalled();
  });

  it("prints one friendly line for a bad quote --amount", async () => {
    await runCli(["quote", "--amount", "-1"]);
    expect(errorOutput()).toMatch(/Error: Invalid --amount "-1"/);
    expect(process.exitCode).toBe(2);
    expect(mocks.quoteBestFeeDetailed).not.toHaveBeenCalled();
  });

  it("surfaces a runPayday failure as one friendly line, exit 2", async () => {
    mocks.runPayday.mockRejectedValue(new Error("execution requested but no private key provided"));
    await runCli(["payday", "--amount", "0.1", "--execute"], { PAYDAY_DRY_RUN: "0" });
    expect(errorOutput()).toContain("Error: execution requested but no private key provided");
    expect(process.exitCode).toBe(2);
  });

  it("stringifies a non-Error throw from runPayday", async () => {
    // eslint-disable-next-line prefer-promise-reject-errors -- String(e) path
    mocks.runPayday.mockRejectedValue("boom-string");
    await runCli(["payday"]);
    expect(errorOutput()).toContain("Error: boom-string");
    expect(process.exitCode).toBe(2);
  });

  it("falls back to the default amount when --amount has no value", async () => {
    await runCli(["payday", "--amount"]);
    expect(mocks.runPayday).toHaveBeenCalledWith("0.1", expect.anything());
  });
});
