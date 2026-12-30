# FAQ

**What is this?**
An autonomous agent that, when payday lands, splits it 50/30/20
(needs/savings/fun) and swaps each slice to its target asset via Uniswap
V3 on Sepolia testnet — with hard guardrails so it cannot drain a wallet.
Built for ETHGlobal Agentic Markets, Uniswap track.
Live site: https://backburner036-prog.github.io/payday-agent/

**Is this real money?**
No. It runs on Sepolia testnet, and dry-run is the default: it reports
what it would do without sending transactions. Real Sepolia swaps need
`PAYDAY_DRY_RUN=0` plus `--execute` and a testnet-only private key.
Never use a mainnet key with this.

**What stops it from draining a wallet?**
Guardrails: dry-run by default, 0.5% maximum slippage enforced on-chain,
a 0.5 WETH per-transaction cap, and a WETH/USDC/DAI allowlist.

**Do I need a Uniswap API key?**
No. Without one it quotes on-chain via QuoterV2. The key is optional.

**How do I try it?**
`npm install`, `npm test` (unit tests, no network), then
`npm run payday -- --amount 0.1` for a dry-run report.

**Is it a payday loan / invoice tool / payout board?**
None of those. It is the open-source Uniswap V3 payday splitter on
Sepolia described above.

**What licence?**
MIT. Free and open-source, no subscription and no per-trade fee from the
agent itself (network gas and pool fees still apply on-chain).

**Does the demo page track visitors?**
The live demo loads Sentry (error reporting) and PostHog (page-view
analytics, session recording disabled, autocapture off) so breakage and
real usage are visible. No wallet keys or form data are collected; the
agent itself stays dry-run/testnet by default.
