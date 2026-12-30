# Troubleshooting — payday-agent

Payday Agent — autonomous agent that splits payday 50/30/20 and swaps each slice via Uniswap V3 on Sepolia. ETHGlobal Agentic Markets, Uniswap track.

## First checks

- Confirm you are on the default branch (`master`) and have the latest changes.
- Read the README setup section end to end before changing code; most failures are a skipped setup step.
- Never paste secrets, tokens, private keys, or `.env` contents into an issue, log, or chat. Redact them first.

## Stack notes

- Node.js — check `package.json` scripts and the lockfile before reinstalling dependencies.
- Python — use a fresh virtual environment and the Python version named in CI/README.
- Static HTML — serve the folder over HTTP instead of opening files directly, so relative assets and fetch calls behave as in production.

## Reproduce CI locally

CI in this repository runs:

```bash
npm ci
npm run build
```

If a check fails locally and in CI with the same output, fix that first. If it only fails in CI, compare versions (runtime, OS, dependency lockfile) between your machine and the workflow file under `.github/workflows/`.

## Repository layout

- `.env.example`
- `.github`
- `.gitignore`
- `AGENTS.md`
- `AI_USAGE.md`
- `CHANGELOG.md`
- `CODE_OF_CONDUCT.md`
- `CONTRIBUTING.md`
- `FAQ.md`
- `FEEDBACK.md`
- `LICENSE`
- `PLAN.md`
- `README.md`
- `SECURITY.md`
- `agent`
- `docs`
- `integrations`
- `package-lock.json`
- `package.json`
- `test`
- `tsconfig.json`
- `vitest.config.ts`
- `web`

## Still stuck?

Open an issue with: what you ran, what you expected, the exact error output (secrets redacted), and your OS/runtime versions. Small, reproducible reports get fixed fastest.

## Documentation

- [README](../README.md)
- [FAQ](../FAQ.md)
- [Agent guide](../AGENTS.md)
- [Changelog](../CHANGELOG.md)
