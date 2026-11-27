// Integration test — REAL Uniswap V3 swap on a Sepolia fork (Anvil).
// Run: npm run test:integration   (skipped unless RUN_INTEGRATION=1)
// Needs: anvil in PATH (~/.foundry/bin) + network access to the Sepolia RPC.
// No Sepolia ETH, no faucet, no real funds: Anvil accounts are pre-funded
// with 10_000 ETH each and the fork mirrors Sepolia state (pools, Quoter,
// SwapRouter02, WETH/USDC/DAI) at fork time.
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { Contract, JsonRpcProvider, Wallet, parseEther, formatUnits } from "ethers";
import { ADDRESSES, ERC20_ABI, SEPOLIA_RPC_URL } from "../agent/addresses.js";
import { runPayday } from "../agent/payday.js";

const ANVIL_PORT = 8545;
const ANVIL_URL = `http://127.0.0.1:${ANVIL_PORT}`;
// Anvil default account #0 — well-known test key, never real funds.
const ANVIL_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";

const WETH_ABI = [
  "function deposit() external payable",
  "function balanceOf(address) external view returns (uint256)",
  "function approve(address spender, uint256 amount) external returns (bool)",
] as const;

let anvil: ChildProcess | null = null;

async function waitForAnvil(url: string, tries = 90): Promise<void> {
  for (let i = 0; i < tries; i++) {
    try {
      const p = new JsonRpcProvider(url);
      await p.getBlockNumber();
      return;
    } catch {
      // Fork mode fetches Sepolia state on boot; can take ~70s on public RPC.
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error("anvil did not come up");
}

describe("payday agent on Sepolia fork", () => {
  beforeAll(async () => {
    if (!process.env.RUN_INTEGRATION) return;
    anvil = spawn("anvil", [
      "--fork-url", SEPOLIA_RPC_URL,
      "--port", String(ANVIL_PORT),
      "--silent",
    ], { env: { ...process.env, PATH: `${process.env.HOME}/.foundry/bin:${process.env.PATH}` } });
    await waitForAnvil(ANVIL_URL);
  }, 240_000);

  afterAll(() => {
    anvil?.kill("SIGTERM");
    anvil = null;
  });

  it("executes the full payday: wrap, split, swap via SwapRouter02, receipt on fork", async () => {
    if (!process.env.RUN_INTEGRATION) {
      console.log("skipped (set RUN_INTEGRATION=1)");
      return;
    }
    const provider = new JsonRpcProvider(ANVIL_URL);
    const signer = new Wallet(ANVIL_KEY, provider);
    const me = await signer.getAddress();

    // 1. Wrap 1 ETH -> WETH (fork gives the account 10_000 ETH).
    const weth = new Contract(ADDRESSES.WETH, WETH_ABI, signer);
    await (await weth.deposit({ value: parseEther("1") })).wait();
    expect(await weth.balanceOf(me)).toBe(parseEther("1"));

    // 2. Run the agent for real: 0.1 WETH payday, execute on the fork.
    const report = await runPayday("0.1", {
      rpcUrl: ANVIL_URL,
      execute: true,
      privateKey: ANVIL_KEY,
      policy: { dryRun: false },
      trigger: "integration-test-anvil-fork",
    });
    expect(report.dryRun).toBe(false);
    expect(report.summary.swapsQuoted).toBe(2);
    expect(report.summary.swapsBlocked).toBe(0);
    expect(report.summary.executed).toBe(2);

    // 3. Verify on-chain effects: USDC + DAI balances grew, WETH fell by 0.08.
    const usdc = new Contract(ADDRESSES.USDC, ERC20_ABI, provider);
    const dai = new Contract(ADDRESSES.DAI, ERC20_ABI, provider);
    const usdcBal: bigint = await usdc.balanceOf(me);
    const daiBal: bigint = await dai.balanceOf(me);
    const wethBal: bigint = await weth.balanceOf(me);
    expect(usdcBal).toBeGreaterThan(0n);
    expect(daiBal).toBeGreaterThan(0n);
    expect(wethBal).toBe(parseEther("0.92")); // 1 - 0.05 - 0.03; 0.02 fun stays
    console.log(
      `fork result: USDC=${formatUnits(usdcBal, 6)} DAI=${formatUnits(daiBal, 18)} WETH=${formatUnits(wethBal, 18)}`,
    );
    for (const s of report.slices) {
      const ex = s.execution as { txHash?: string };
      if (ex.txHash) {
        const rc = await provider.getTransactionReceipt(ex.txHash);
        expect(rc?.status).toBe(1);
        console.log(`  ${s.bucket}: tx ${ex.txHash} block ${rc?.blockNumber}`);
      }
    }
  }, 300_000);
});
