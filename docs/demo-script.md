# Demo script — Payday Agent (2–4 min, human narration, ≥720p)

Rules (ETHGlobal standard): 2–4 minutes, at least 720p, **human voiceover —
no TTS / AI voice**, no sped-up footage, no phone recording. Capture the
screen at 1080p, one take if possible. This script is ~3 minutes spoken.

## Shots

### 0:00–0:20 — The problem (terminal + README on screen)
> "Every payday, the same manual chore: split your salary, open an exchange,
> swap each part by hand — and hope you don't fat-finger a zero. Payday Agent
> does it for you: the moment payday lands, it splits it fifty-thirty-twenty
> and swaps each slice on Uniswap — with guardrails so it can never drain
> your wallet."

Show: README header + the split diagram.

### 0:20–1:10 — Live quote on Sepolia (terminal)
Run: `npm run quote -- --amount 0.1`
> "No API key, no funds, no account. The agent asks Uniswap's Quoter on
> Sepolia directly. Fifty percent — needs — becomes thirty-seven thirty-one
> USDC. Thirty percent — savings — becomes forty-six sixty-three DAI.
> Twenty percent stays as WETH. Every quote is a free on-chain read."

> Numbers above are the live 29 Nov 2026 quote (0.05 WETH → 3,731.60 USDC,
> fee 0.05%). Testnet pool prices drift daily — re-run `npm run quote`
> right before recording and read the numbers off the screen, do not trust
> this script's figures.

Show the real output. Point at the fee tiers (best of 500 / 3000 / 10000).

### 1:10–1:50 — Guardrails (policy.ts on screen, then dry-run)
Run: `npm run payday -- --amount 0.1`
> "Before anything moves, the policy checks run: a per-transaction cap, a
> half-percent max slippage enforced on-chain, and an allowlist — only WETH,
> USDC and DAI. Default mode is dry-run: the agent builds the swap calldata
> and sends nothing."

Show the JSON report: `"dryRun": true`, policy `"ok": true`, calldata present.

### 1:50–2:40 — Real swaps on a Sepolia fork (terminal)
Run: `npm run test:integration`
> "And it does execute. On a local fork of Sepolia, the agent wraps ETH,
> splits, and sends two real Uniswap V3 swaps through the Swap Router.
> Receipts on the fork — USDC thirty-seven eighty-eight, DAI forty-six
> sixty-three, and the fun bucket still sitting in WETH."

> Numbers above are the 29 Nov 2026 re-run (USDC 3,788.97, DAI 4,663.77,
> WETH 0.92). Re-run `npm run test:integration` right before recording and
> read the numbers off the screen — testnet pool prices drift daily.

Show the test output: tx hashes + final balances. Say explicitly the fork
hashes are not Sepolia transactions.

### 2:40–3:00 — Dashboard (browser, localhost:4173)
> "The dashboard shows the same run: edit the plan, preview the split, see
> the quotes and the policy verdicts. Payday Agent — split it, swap it, and
> never let the agent touch more than you allow."

End card: repo URL + "Uniswap track — ETHGlobal Agentic Markets".

## Capture checklist
- [ ] 1080p screen capture, system audio off, mic on
- [ ] Terminal font ≥ 14pt, dark theme, no notifications
- [ ] Run `npm run quote` once before recording (warm RPC, stable numbers)
- [ ] Keep the take under 4:00; cut only dead air, never speed up
- [ ] Subtitle file from this script (optional but helps judges)
