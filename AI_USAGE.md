# AI Usage & Attribution — Payday Agent

## AI assistance

This project was built with AI assistance (Muse, Meta's coding agent) from a
written plan (`PLAN.md`, authored by the team's coordinator). The AI wrote the
TypeScript agent, the React dashboard, tests, and these docs, and ran the
verification commands (live Sepolia quotes, Anvil fork integration test).
All external facts in this repo were verified live at build time, not taken
from the model's memory:

- Sepolia RPC liveness and block height (publicnode, 27 Nov 2026)
- Uniswap V3 contract addresses from the official deployments feed
  (`developers.uniswap.org/deployments.json`, generated 2026-11-09)
- Token addresses verified on-chain (`symbol()`/`name()`/`decimals()` +
  `Factory.getPool()` for fee tiers 500/3000/10000)
- Uniswap API key rejection (`ACCESS_DENIED`, 27 Nov 2026)
- Live quotes and fork-execution receipts (numbers in README are measured,
  not estimated)

## Reuse disclosure (prior work)

The **split arithmetic only** — shares in basis points summing to 10,000,
integer-division dust remainder to the last bucket — is adapted from
`payday-splitter` (`src/PaydaySplitter.sol`), the author's own submission to
a different hackathon (Reactive Omni, "Set It and Forget It" track).
That contract splits escrowed ETH to three beneficiary addresses via
Reactive Network callbacks on Unichain Sepolia.

What is new here: everything else. Different chain (Ethereum Sepolia),
different execution (Uniswap V3 swaps via QuoterV2/SwapRouter02 instead of
Reactive callbacks), different architecture (off-chain TypeScript agent +
dashboard instead of a Solidity splitter), and a new repo. The
`payday-splitter` repo itself is untouched and is not submitted here.

## What the human still does

- Applies to ETHGlobal and submits (dashboard + GitHub repo creation).
- Records the demo video narration (human voice required; no TTS/AI voice).
- Fills the Uniswap Developer Feedback Form (links this repo's `FEEDBACK.md`).
- Decides on any real Sepolia funds / faucet use (none used for v1).
