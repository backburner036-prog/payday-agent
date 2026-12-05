// SPDX-License-Identifier: MIT
/**
 * CLI amount parsing — one friendly error instead of a stack trace.
 *
 * F7 fix: `parseUnits("--amount abc")` used to throw deep inside the CLI
 * and crash with a stack trace. parseAmountEth rejects anything that is
 * not a plain positive decimal up front, with a message a human can act
 * on. It does NOT reject "0" — that is caught downstream by splitAmount
 * ("payday amount must be > 0"), which the CLI top-level handler also
 * prints as one friendly line.
 */
import { parseUnits } from "ethers";

export function parseAmountEth(raw: string): bigint {
  const trimmed = raw.trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) {
    throw new Error(`Invalid --amount "${raw}": expected a positive number of WETH, e.g. --amount 0.1`);
  }
  try {
    return parseUnits(trimmed, 18);
  } catch {
    throw new Error(`Invalid --amount "${raw}": expected a positive number of WETH, e.g. --amount 0.1`);
  }
}
