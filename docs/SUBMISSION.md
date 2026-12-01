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
| **Real Sepolia swaps (30 Nov 2026)** | ✅ faucet 0.05 ETH → wrap 0.04 WETH → 2 swaps, all receipts status 1: USDC tx `0xec2a87cc…` (607.07 USDC), DAI tx `0x44fc77be…` (4594.59 DAI); final ETH 0.01 / WETH 0.024 / USDC 607.07 / DAI 4594.59 — `docs/sepola-swap-20261130.json` |
| Dashboard (`web/`) build + serve | ✅ `dist/` built, `report.json` served |
| README / FEEDBACK.md / AI_USAGE.md / LICENSE | ✅ |
| Demo script | ✅ `docs/demo-script.md` (capture + human voice = human step) |
| Repo commit history | ✅ 9 commits, 29 Nov 2026 |
| Apply (Hacker, solo) | ✅ submitted 29 Nov 2026 21:12 WIB via IDR's phone (account backburner036@gmail.com, name Joko Selamat Sentosa) — "Application received!", awaiting acceptance email |
| Acceptance | ✅ **ACCEPTED 1 Dec 2026 12:45 WIB** — email from Kartik Talwar (kartik@ethglobal.com). RSVP within 3 days (~4 Dec 12:45 WIB) via the event dashboard. |
| RSVP + deposit | ⏳ RSVP on the dashboard, then stake **0.005 ETH** deposit to confirm attendance (refundable after successful participation). Needs IDR's decision + funding (mainnet wallets are 0). Discord link appears on the dashboard after staking. |

## Still to do (human / parent steps — NOT builder)

1. **Uniswap brief — checked 29 Nov 2026, details NOT yet published.**
   Official prize page (`ethglobal.com/events/agenticmarkets/prizes/uniswap-foundation`,
   verified via IDR's phone): Uniswap Foundation **$5,000 confirmed**,
   but the prize card reads "Prize details coming soon" — no breakdown,
   no qualification text yet. The "Best Uniswap API integration"
   1st $2,500 / 2nd $1,500 / 3rd $1,000 + FEEDBACK.md requirement seen in
   search results is NOT confirmed on the official page. The plan stays
   dual-variant (API client + on-chain V3 stack); FEEDBACK.md stays in the
   repo either way. **Re-check the prize page before submit (6 Dec).**
   (Correct event URL: `ethglobal.com/events/agenticmarkets` — no hyphen;
   `/agentic-markets` 404s. VM browsers are Cloudflare-blocked; official
   pages were verified via IDR's phone.)
2. **After acceptance** (only then): connect Discord + temporary deposit of
   **0.005 ETH** to attend — refundable after successful participation.
   Do NOT deposit before the acceptance email arrives.
3. **Demo video**: screen capture + human narration per `docs/demo-script.md`.
4. **Uniswap Developer Feedback Form** at submit time, linking `FEEDBACK.md`.
5. **Stretch — DONE 30 Nov 2026**: real Sepolia swap landed (faucet 0.05 ETH
   → wrap 0.04 WETH → USDC + DAI swaps, receipts verified;
   `docs/sepola-swap-20261130.json`). USDC slice first failed to quote
   (transient), retried minutes later with the repo's own code path and
   succeeded. Submit with this proof.

## Key facts for the submit form

(Official, verified from the event Info tab via IDR's phone, 29 Nov 2026:
submit deadline **Sunday 6 Dec 2026 12:00 EST = 7 Dec 00:00 WIB**; demo
video **2–4 minutes, required**; submit via the Hacker Dashboard with
title, description, repo link; Partner Prizes are picked on the last step
of the submit form, **up to 3** — Uniswap is picked there.)

- **Title:** Payday Agent
- **Track:** Uniswap (only)
- **One-liner:** Autonomous agent that splits payday 50/30/20 and swaps each
  slice to its target asset via Uniswap V3 on Sepolia, with guardrails.
- **Repo:** https://github.com/backburner036-prog/payday-agent (public, pushed 29 Nov 2026, 9 commits, branch master)
- **Telegram (for the Uniswap Developer Feedback Form):** @cekingsS
- **Video:** (link — added after capture)
- **Uniswap integration:** QuoterV2 on-chain quotes + SwapRouter02 execution
  on Sepolia; optional Uniswap API client (key-gated); see README table.

## Known honest limitations

- Sepolia pool prices are testnet prices, not market prices.
- Fork tx hashes in the integration test are local-fork only, not Sepolia.
- The Uniswap API path is untested end-to-end (no key available to the
  builder); it is optional and never on the critical path.
- No custom Splitter contract in v1 (stretch goal, deliberately not gating).
