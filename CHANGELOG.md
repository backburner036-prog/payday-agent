# Changelog

## Unreleased

- Sentry error monitoring and PostHog web analytics (no session replay) added to the live demo.

All notable changes to this project are documented here. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased] — 2026-12-30

### Added

- `AGENTS.md` (instructions for AI agents and bots, including the money
  safety rules), `FAQ.md`, and this changelog; README now links all
  three under Docs.

## [1.0.0] — 2026-12-30

- First tagged release of the ETHGlobal Agentic Markets build: 50/30/20
  payday split with Uniswap V3 swaps on Sepolia, dry-run by default,
  guardrails (0.5% max slippage on-chain, 0.5 WETH per-transaction cap,
  WETH/USDC/DAI allowlist), on-chain QuoterV2 quotes with no API key
  required, unit tests in CI, Anvil-fork integration tests, and the
  GitHub Pages site.
- Proof recorded in the README: live Sepolia quote (29 Nov 2026) and
  real Sepolia testnet swaps (30 Nov 2026).
