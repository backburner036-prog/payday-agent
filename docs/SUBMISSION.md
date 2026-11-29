# Submission notes — Payday Agent

## Status (27 Nov 2026, end of build day 1)

v1 is **complete and green**: agent core, live Sepolia quotes, Anvil-fork
execution, dashboard, docs. Nothing in v1 needs Sepolia ETH, a faucet, or
any payment.

| Check | Status |
|---|---|
| `npm test` (11 unit tests) | ✅ green |
| `npm run typecheck` | ✅ clean |
| Live Sepolia quote (QuoterV2, 0.1 WETH) | ✅ 2 quotes + 1 hold, `docs/dry-run-20261127.json` |
| Anvil fork integration (real V3 swaps) | ✅ 2 txs, receipts, balances verified (re-verified 29 Nov 2026: USDC 3788.97, DAI 4663.77, WETH 0.92) |
| Dashboard (`web/`) build + serve | ✅ `dist/` built, `report.json` served |
| README / FEEDBACK.md / AI_USAGE.md / LICENSE | ✅ |
| Demo script | ✅ `docs/demo-script.md` (capture + human voice = human step) |
| Repo commit history | ✅ 9 commits, 29 Nov 2026 |
| Apply (Hacker, solo) | ✅ submitted 29 Nov 2026 21:12 WIB via IDR's phone (account backburner036@gmail.com, name Joko Selamat Sentosa) — "Application received!", awaiting acceptance email |

## Still to do (human / parent steps — NOT builder)

1. **Verify the Uniswap brief for Agentic Markets** on the official event
   page — the plan was built for both known variants (API +
   Stack); if the official brief is only one, adjust wording, not code.
   (Correct event URL: `ethglobal.com/events/agenticmarkets` — no hyphen;
   `/agentic-markets` 404s. Prizes page still unverified from the VM:
   Cloudflare blocks all VM browsers; check it on IDR's phone.)
2. **After acceptance** (only then): connect Discord + temporary deposit of
   **0.005 ETH** to attend — refundable after successful participation.
   Do NOT deposit before the acceptance email arrives.
3. **Demo video**: screen capture + human narration per `docs/demo-script.md`.
4. **Uniswap Developer Feedback Form** at submit time, linking `FEEDBACK.md`.
5. **Stretch only**: real Sepolia swap (needs Sepolia ETH for gas + WETH;
   faucet retry scheduled 30 Nov 2026 06:45 WIB). If it never lands, submit
   with the quote + dry-run + fork proof — that is the honest package, and
   it is already complete.

## Key facts for the submit form

- **Title:** Payday Agent
- **Track:** Uniswap (only)
- **One-liner:** Autonomous agent that splits payday 50/30/20 and swaps each
  slice to its target asset via Uniswap V3 on Sepolia, with guardrails.
- **Repo:** https://github.com/backburner036-prog/payday-agent (public, pushed 29 Nov 2026, 9 commits, branch master)
- **Video:** (link — added after capture)
- **Uniswap integration:** QuoterV2 on-chain quotes + SwapRouter02 execution
  on Sepolia; optional Uniswap API client (key-gated); see README table.

## Known honest limitations

- Sepolia pool prices are testnet prices, not market prices.
- Fork tx hashes in the integration test are local-fork only, not Sepolia.
- The Uniswap API path is untested end-to-end (no key available to the
  builder); it is optional and never on the critical path.
- No custom Splitter contract in v1 (stretch goal, deliberately not gating).
