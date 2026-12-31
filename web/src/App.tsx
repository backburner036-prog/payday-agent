import { useEffect, useMemo, useState } from "react";

type Slice = {
  bucket: string;
  amountIn: string;
  targetAddress: string;
  targetSymbol: string;
  isHold: boolean;
  quote: { amountOut: string; amountOutHuman: string; fee: number; gasEstimate: string; source: string } | null;
  quoteError?: string;
  policy: { ok: boolean; reason?: string };
  execution: { skipped?: boolean; reason?: string; dryRun?: boolean; txHash?: string; blockNumber?: number; amountOutMinimum?: string; calldata?: string };
};

type Report = {
  chainId: number;
  amountInTotalHuman: string;
  dryRun: boolean;
  executedAt: string;
  slices: Slice[];
  summary: { swapsQuoted: number; swapsBlocked: number; holds: number; executed: number };
};

const TOKENS = [
  { symbol: "WETH", address: "0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14", decimals: 18 },
  { symbol: "USDC", address: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238", decimals: 6 },
  { symbol: "DAI", address: "0x68194a729C2450ad26072b3D33ADaCbcef39D574", decimals: 18 },
];

const DEFAULT_BUCKETS = [
  { name: "needs", bps: 5000, target: "USDC" },
  { name: "savings", bps: 3000, target: "DAI" },
  { name: "fun", bps: 2000, target: "WETH" },
];

function splitPreview(amountEth: number, buckets: { name: string; bps: number; target: string }[]) {
  const total = BigInt(Math.round(amountEth * 1e18));
  let allocated = 0n;
  return buckets.map((b, i) => {
    const amount = i === buckets.length - 1 ? total - allocated : (total * BigInt(b.bps)) / 10000n;
    if (i !== buckets.length - 1) allocated += amount;
    return { ...b, amountEth: Number(amount) / 1e18 };
  });
}

export default function App() {
  const [report, setReport] = useState<Report | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [amount, setAmount] = useState(0.1);
  const [buckets, setBuckets] = useState(DEFAULT_BUCKETS);
  const bpsSum = buckets.reduce((a, b) => a + b.bps, 0);

  useEffect(() => {
    fetch("./report.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setReport)
      .catch((e) => setLoadError(`No report.json yet — run: npm run payday -- --amount 0.1 --out web/public/report.json (${e})`));
  }, []);

  const preview = useMemo(() => splitPreview(amount, buckets), [amount, buckets]);

  return (
    <div style={{ fontFamily: "system-ui, sans-serif", maxWidth: 880, margin: "0 auto", padding: 24, color: "#111" }}>
      <h1>💸 Payday Agent</h1>
      <p>
        Autonomous agent that splits payday <strong>50/30/20</strong> and swaps each slice to its target asset via{" "}
        <strong>Uniswap V3 on Sepolia</strong> — with guardrails (per-tx cap, max slippage 0.5%, token allowlist, dry-run by
        default).
      </p>

      <section style={{ border: "1px solid #ddd", borderRadius: 8, padding: 16, marginBottom: 16 }}>
        <h2>1 · Edit the plan</h2>
        <label>
          Payday amount (WETH):{" "}
          <input type="number" step="0.01" min="0.001" value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
        </label>
        {buckets.map((b, i) => (
          <div key={b.name} style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
            <strong style={{ width: 70 }}>{b.name}</strong>
            <input
              type="range" min={0} max={10000} step={100} value={b.bps}
              onChange={(e) => setBuckets(buckets.map((x, j) => (j === i ? { ...x, bps: Number(e.target.value) } : x)))}
            />
            <span style={{ width: 60 }}>{(b.bps / 100).toFixed(1)}%</span>
            <select value={b.target} onChange={(e) => setBuckets(buckets.map((x, j) => (j === i ? { ...x, target: e.target.value } : x)))}>
              {TOKENS.map((t) => (<option key={t.symbol} value={t.symbol}>{t.symbol}</option>))}
            </select>
            <span>→ {preview[i].amountEth.toFixed(4)} WETH</span>
          </div>
        ))}
        <p style={{ color: bpsSum === 10000 ? "green" : "red" }}>
          Shares sum to {(bpsSum / 100).toFixed(1)}% {bpsSum === 10000 ? "✓" : "— must be 100%"}
        </p>
        <p style={{ fontSize: 13, color: "#555" }}>
          Dust remainder from integer division goes to the last bucket (same rule as the split math in{" "}
          <code>agent/plan.ts</code>).
        </p>
      </section>

      <section style={{ border: "1px solid #ddd", borderRadius: 8, padding: 16, marginBottom: 16 }}>
        <h2>2 · Latest agent run</h2>
        {loadError && <p style={{ color: "#a00" }}>{loadError}</p>}
        {report && (
          <>
            <p>
              {report.amountInTotalHuman} · chain {report.chainId} (Sepolia) ·{" "}
              {report.dryRun ? "DRY-RUN (no tx sent)" : "EXECUTED"} · {new Date(report.executedAt).toLocaleString()}
            </p>
            <p>
              Quoted: {report.summary.swapsQuoted} · Blocked by policy: {report.summary.swapsBlocked} · Holds:{" "}
              {report.summary.holds} · Executed: {report.summary.executed}
            </p>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr><th style={{ textAlign: "left" }}>Bucket</th><th style={{ textAlign: "left" }}>In</th><th style={{ textAlign: "left" }}>Quote out</th><th style={{ textAlign: "left" }}>Policy</th><th style={{ textAlign: "left" }}>Execution</th></tr>
              </thead>
              <tbody>
                {report.slices.map((s) => (
                  <tr key={s.bucket} style={{ borderTop: "1px solid #eee" }}>
                    <td>{s.bucket}</td>
                    <td>{(Number(s.amountIn) / 1e18).toFixed(4)} WETH</td>
                    <td>
                      {s.quote
                        ? `${s.quote.amountOutHuman} ${s.targetSymbol} (fee ${s.quote.fee / 10000}%, ${s.quote.source})`
                        : s.isHold ? "hold — no swap" : `no quote: ${s.quoteError ?? ""}`}
                    </td>
                    <td style={{ color: s.policy.ok ? "green" : "red" }}>{s.policy.ok ? "✓ pass" : `✗ ${s.policy.reason}`}</td>
                    <td>
                      {"txHash" in s.execution && s.execution.txHash ? (
                        <a href={`https://sepolia.etherscan.io/tx/${s.execution.txHash}`} target="_blank" rel="noreferrer">
                          {s.execution.txHash.slice(0, 12)}… (block {s.execution.blockNumber})
                        </a>
                      ) : "reason" in s.execution && s.execution.reason ? (
                        s.execution.reason
                      ) : "dryRun" in s.execution && s.execution.dryRun ? (
                        <>dry-run — calldata built, nothing sent</>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p style={{ fontSize: 13, color: "#555" }}>
              Note: Sepolia pool prices are testnet prices, not real-market prices (e.g. 0.05 WETH quoted ≈ 3,731 USDC on 29 Nov 2026).
              Tx links point at Sepolia Etherscan; fork-test txs (see test/integration.test.ts) live only on the local
              Anvil fork, not on Sepolia.
            </p>
          </>
        )}
      </section>

      <section style={{ border: "1px solid #ddd", borderRadius: 8, padding: 16 }}>
        <h2>3 · Run it yourself</h2>
        <pre style={{ background: "#f6f6f6", padding: 12, overflowX: "auto" }}>{`npm install
npm test                    # 11 unit tests (no network)
npm run quote -- --amount 0.1
npm run payday -- --amount 0.1 --out web/public/report.json
npm run test:integration    # real V3 swaps on an Anvil Sepolia fork`}</pre>
        <p style={{ fontSize: 13, color: "#555" }}>
          Execution is opt-in twice: <code>PAYDAY_DRY_RUN=0</code> + <code>--execute</code> + <code>PRIVATE_KEY</code>{" "}
          (testnet only). Default is always dry-run.
        </p>
      </section>
    </div>
  );
}
