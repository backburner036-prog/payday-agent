# AGENTS.md — instructions for AI agents and bots

Payday Agent: an autonomous agent that splits payday 50/30/20 and swaps
each slice via Uniswap V3 on **Sepolia testnet**, built by AKAS — Aksara
Labs for ETHGlobal Agentic Markets (Uniswap track).
Live site: https://backburner036-prog.github.io/payday-agent/

## Money safety — hard rules, never weaken these

- **Dry-run is the default.** Real Sepolia swaps need both
  `PAYDAY_DRY_RUN=0` and `--execute`. Never change the default, and never
  run `--execute` without the user's explicit confirmation in that
  session.
- **Testnet only.** `PRIVATE_KEY` is for a Sepolia testnet wallet. Never
  ask for, accept, print, log, or commit a mainnet private key. Never
  paste any private key into chat.
- Guardrails stay: 0.5% maximum slippage enforced on-chain, 0.5 WETH
  per-transaction cap, WETH/USDC/DAI allowlist. Do not raise caps or
  widen the allowlist to make a demo "work".
- This is not financial advice and not a payday loan, invoice tool, or
  contributor payout board — do not describe it as any of those.

## Setup and tests

```sh
npm install
npm test                    # unit tests, no network
npm run quote -- --amount 0.1
npm run payday -- --amount 0.1   # dry-run (default)
```

Configuration is via `.env` copied from `.env.example` (never commit
`.env`). Everything is optional: without a Uniswap API key the agent uses
on-chain QuoterV2. `npm run test:integration` runs real V3 swaps on an
Anvil Sepolia fork and needs `anvil` installed.

CI runs `npm ci` + `npm test` on Node 20; a separate workflow deploys
the site to GitHub Pages. Do not break either.

## Sponsor credits — do not remove

Keep the AKAS — Aksara Labs credit, the Web research integration section,
and any sponsor/attribution lines in the README exactly as they are.

## Secrets and safety

- Never commit secrets: no API keys, tokens, passwords, private keys, or
  `.env` files. Keep them in environment variables or a local untracked
  `.env` (mode 600). Never paste a secret into chat, an issue, or a log.
- If you find a secret in this repo or its history, stop, do not copy it
  anywhere, and tell the maintainer privately (see `SECURITY.md`).
- Do not weaken safety defaults, disclaimers, or sponsor credits to make a
  change "look cleaner". Sponsor and attribution lines in the README stay
  exactly as they are unless the maintainer says otherwise.

## Before you finish

- Run the tests above and make sure CI would pass.
- Scan your diff for secrets (keys, tokens, passwords, private data).
- Keep changes small and describe what you verified, not just what you edited.
