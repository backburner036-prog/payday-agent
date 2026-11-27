# Uniswap Developer Feedback — Payday Agent (ETHGlobal Agentic Markets)

Builder experience using the Uniswap API, Developer Platform, SDKs and
on-chain contracts while building Payday Agent (27 Nov 2026). This file is
also submitted via the Uniswap Developer Feedback Form at submit time.

## What I built with

- **Uniswap V3 on Sepolia, via `@uniswap/v3-sdk` + `@uniswap/sdk-core` + `ethers` v6** — the agent prices swaps with `QuoterV2.quoteExactInputSingle` (best of fee tiers 500/3000/10000) and executes with `SwapRouter02.exactInputSingle`.
- **Uniswap API (`api.uniswap.org/v1/quote`)** — attempted as an alternative pricing path; see finding #1.
- **Official deployments feed** (`developers.uniswap.org/deployments.json`) for contract addresses.

## What worked

1. **QuoterV2 on-chain quoting is excellent.** A free `eth_call`, no key, no account, no funds — exactly what an autonomous agent needs. Best-fee-tier selection across 500/3000/10000 works; gas estimates come back in the same call. Verified live on Sepolia: 0.05 WETH → 2259.10 USDC, 0.03 WETH → 4663.77 DAI.
2. **The deployments feed is the single source of truth done right.** One JSON file, `generatedAt` timestamp, repo + commit provenance per record, explorer URLs. I verified every address I use against it and against the chain (`symbol()`/`name()`/`decimals()` + `Factory.getPool()`). This should be the pattern every protocol copies.
3. **`SwapRouter02.exactInputSingle` + `amountOutMinimum` is the right safety primitive** for agents: slippage protection enforced on-chain, not in my JS. My integration test (Anvil Sepolia fork) executes two real swaps through it with receipts.
4. **SDK packages install cleanly** (`@uniswap/sdk-core`, `@uniswap/v3-sdk`) and their types line up with ethers v6.

## What did NOT work / friction

1. **Uniswap API without a key returns `ACCESS_DENIED` — and the docs don't say so up front.**
   `POST https://api.uniswap.org/v1/quote` with no key → `{"errorCode":"ACCESS_DENIED"}` (verified 27 Nov 2026). There is no free/no-key tier, no sandbox, and no clear statement on the quote docs page that a key is mandatory before you write any code. For a hackathon agent, that means the API cannot be the only pricing path — I had to build the on-chain Quoter path first and treat the API as optional. Suggestion: state the key requirement + how to get one on the first page of the API docs, and return a `401` with a link to the key page instead of a bare `ACCESS_DENIED`.
2. **Token addresses are not in the deployments feed.** The feed covers protocol contracts but not the testnet tokens an agent actually swaps (WETH/USDC/DAI on Sepolia). I had to triangulate them from Etherscan + a third-party repo baseline, then verify each on-chain (`symbol`/`name`/`decimals` + pool existence). One copy-paste checksum error (USDC `...4b...` vs `...4B...`) silently broke every USDC quote until ethers rejected the checksum — a checksum typo in a docs page would have cost a hackathon team hours. Suggestion: add a `tokens` section to `deployments.json` (at least WETH + canonical stables per testnet), with checksummed addresses.
3. **Sepolia pool prices are junk, with no warning anywhere.** 0.05 WETH quotes ≈ 2,259 USDC (~$45k/ETH implied). The pools are real and liquid, but a builder demoing "swap $150 of payday" shows nonsense dollar values. This is testnet reality, not a Uniswap bug — but a note in the Sepolia docs ("testnet pool prices are not market prices; use them for mechanics, not value") would save every team the confusion.
4. **No `getPool`-style discovery hint in the V3 docs for agents.** Finding whether a pool exists for a pair/fee tier means calling the Factory yourself; the docs page lists deployments but not "how an agent finds a pool". A one-paragraph "agent quickstart" (factory → getPool → quoter → router) in the docs would have saved ~30 minutes.
5. **QuoterV2 vs Quoter (v1) naming is a trap.** Old tutorials use `Quoter` (0.3% era) while current Sepolia deployments expose `QuoterV2`. The docs don't prominently say "use QuoterV2". I found the right address only via the deployments feed.

## Bugs encountered

- None in Uniswap contracts/SDKs. Two bugs were mine: (a) a wrong EIP-55 checksum copied for USDC (see #2 above); (b) assuming a `WETH/USDC` pool with a non-zero address implies a quotable pool — in fact `getPool` returns an address even for a pool with zero liquidity (USDC/DAI fee 500: address exists in factory records but `liquidity() == 0` and `slot0` uninitialized). My quoter now treats "no tier quotes" as "cannot price", not as zero. A docs note that pool existence ≠ liquidity would help.

## Docs gaps (ranked)

1. API key requirement + acquisition, on the quote docs landing page.
2. Testnet token addresses (checksummed) in `deployments.json`.
3. Agent quickstart: factory → quoter → router in one page.
4. Note that Sepolia prices are not market prices.
5. QuoterV2 as the current quoter (deprecate Quoter v1 references in tutorials).

## Overall

The on-chain stack (QuoterV2 + SwapRouter02 + deployments feed) is genuinely agent-friendly: keyless, free to read, and safe to execute against with on-chain slippage guards. The API side is the opposite for a new builder — key-gated with no discoverable free path. If the Uniswap API is the intended "agentic finance" surface for this hackathon, the key friction is the single biggest DX issue I hit.
