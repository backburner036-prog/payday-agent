// SPDX-License-Identifier: MIT
/**
 * CLI — the agent's hands.
 *
 *   npm run payday -- --amount 0.1            dry-run (default): split + quote + policy, send nothing
 *   npm run payday -- --amount 0.1 --execute  REAL swaps on Sepolia (needs PRIVATE_KEY + dryRun=false)
 *   npm run quote -- --amount 0.1             quote the default plan's swap slices only
 *
 * Execution is deliberately hard to do by accident: --execute alone is not
 * enough; the policy must also have dryRun=false (PAYDAY_DRY_RUN=0) AND a
 * PRIVATE_KEY must be present. No key is ever read from a file in the repo.
 */
import "node:process";
import { writeFileSync } from "node:fs";
import { ADDRESSES, SEPOLIA_RPC_URL } from "./addresses.js";
import { parseAmountEth } from "./amount.js";
import { getProvider, quoteBestFeeDetailed, formatQuoteFailures } from "./quote.js";
import { apiKeyPresent, apiQuote } from "./uniswap-api.js";
import { runPayday } from "./payday.js";
import { defaultPlan, splitAmount } from "./plan.js";
import { formatUnits } from "ethers";

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

async function cmdQuote(): Promise<void> {
  const amount = arg("--amount", "0.1");
  // F7: friendly error for a bad --amount instead of a parseUnits crash.
  const amountWei = parseAmountEth(amount);
  const provider = getProvider(process.env.SEPOLIA_RPC_URL ?? SEPOLIA_RPC_URL);
  const plan = defaultPlan(ADDRESSES.WETH, ADDRESSES.USDC, ADDRESSES.DAI);
  const { parseUnits } = await import("ethers");
  const slices = splitAmount(plan, amountWei);
  console.log(`Quoting ${amount} WETH split 50/30/20 on Sepolia (QuoterV2, no API key):`);
  for (const s of slices) {
    if (s.isHold) {
      console.log(`  ${s.bucket.name}: hold ${formatUnits(s.amountIn, 18)} WETH (no swap)`);
      continue;
    }
    // R1: use the detailed quoter so the per-tier failure reasons are
    // visible here too — the plain wrapper (quoteBestFee) throws them
    // away, and this command used to print only "NO QUOTE".
    const detailed = await quoteBestFeeDetailed(provider, plan.inputToken, s.bucket.targetToken, s.amountIn);
    const q = detailed.quote;
    if (!q) {
      console.log(
        `  ${s.bucket.name}: NO QUOTE (no pool/liquidity)` +
          (detailed.failures.length ? ` — ${formatQuoteFailures(detailed.failures)}` : ""),
      );
      continue;
    }
    const dec = s.bucket.targetToken.toLowerCase() === ADDRESSES.USDC.toLowerCase() ? 6 : 18;
    console.log(
      `  ${s.bucket.name}: ${formatUnits(s.amountIn, 18)} WETH -> ${formatUnits(q.amountOut, dec)} ` +
        `(fee ${q.fee / 10000}%, gas est ${q.gasEstimate})`,
    );
  }
  if (apiKeyPresent()) {
    try {
      const api = await apiQuote({
        tokenIn: ADDRESSES.WETH,
        tokenOut: ADDRESSES.USDC,
        amountIn: parseUnits("0.05", 18).toString(),
      });
      console.log(`  Uniswap API quote (optional path): ${api?.amountOut ?? "n/a"}`);
    } catch (e) {
      console.log(`  Uniswap API quote failed (on-chain quote unaffected): ${(e as Error).message}`);
    }
  } else {
    console.log("  Uniswap API: no UNISWAP_API_KEY set — API path skipped (on-chain quote is primary).");
  }
}

async function cmdPayday(): Promise<void> {
  const amount = arg("--amount", "0.1");
  // F7: validate before any work — a bad --amount used to crash with a
  // stack trace inside runPayday. parseAmountEth throws one friendly line.
  parseAmountEth(amount);
  const execute = hasFlag("--execute");
  const dryRunEnv = process.env.PAYDAY_DRY_RUN ?? "1";
  const dryRun = dryRunEnv !== "0";
  if (execute && dryRun) {
    console.log("REFUSED: --execute given but PAYDAY_DRY_RUN is not 0. Dry-run stays on.");
    console.log("To really execute: PAYDAY_DRY_RUN=0 PRIVATE_KEY=0x... npm run payday -- --amount 0.1 --execute");
    process.exitCode = 2;
    return;
  }
  const report = await runPayday(amount, {
    execute,
    privateKey: process.env.PRIVATE_KEY,
    policy: { dryRun },
    trigger: "cli-manual",
  });
  console.log(JSON.stringify(report, (k, v) => (typeof v === "bigint" ? v.toString() : v), 2));
  const out = arg("--out", "");
  if (out) {
    writeFileSync(out, JSON.stringify(report, (k, v) => (typeof v === "bigint" ? v.toString() : v), 2));
    console.log(`Report written to ${out}`);
  }
}

try {
  const cmd = process.argv[2];
  if (cmd === "quote") await cmdQuote();
  else if (cmd === "payday" || !cmd) await cmdPayday();
  else {
    console.error(`Unknown command: ${cmd}\nUsage: payday [--amount 0.1] [--execute] | quote [--amount 0.1]`);
    process.exitCode = 2;
  }
} catch (e) {
  // F7: never dump a stack trace for bad input or a refused run — one
  // friendly line on stderr, exit code 2. Fail-closed: nothing was sent.
  console.error(`Error: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 2;
}
