// SPDX-License-Identifier: MIT
/**
 * Uniswap API client — OPTIONAL path, active ONLY when UNISWAP_API_KEY is set.
 *
 * Verified 27 Nov 2026: POST https://api.uniswap.org/v1/quote with no key
 * returns {"errorCode":"ACCESS_DENIED"}. So this client is never on the
 * critical path: the agent prices via QuoterV2 on-chain (quote.ts) and only
 * consults the API when a key is present, e.g. for the routing the API
 * would suggest. If the key is absent or the API rejects the call, this
 * module reports that fact and the agent continues on the on-chain quote.
 * See FEEDBACK.md for the full DX finding.
 */

export interface ApiQuoteRequest {
  tokenIn: string;
  tokenOut: string;
  amountIn: string; // raw smallest-unit amount, as a decimal string
  chainId?: number;
}

export interface ApiQuoteResult {
  amountOut: string;
  route?: unknown;
  source: "uniswap-api";
}

const API_BASE = "https://api.uniswap.org/v1";

export function apiKeyPresent(): boolean {
  return Boolean(process.env.UNISWAP_API_KEY);
}

/**
 * Ask the Uniswap API for a quote. Returns null when no key is configured
 * (not an error — the on-chain path is the default). Throws on HTTP/API
 * errors so the caller can log the exact failure.
 */
export async function apiQuote(req: ApiQuoteRequest): Promise<ApiQuoteResult | null> {
  const key = process.env.UNISWAP_API_KEY;
  if (!key) return null;
  const res = await fetch(`${API_BASE}/quote`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
      "x-api-key": key,
    },
    body: JSON.stringify({
      tokenIn: req.tokenIn,
      tokenOut: req.tokenOut,
      amount: req.amountIn,
      type: "EXACT_INPUT",
      chainId: req.chainId ?? 11155111,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      `Uniswap API quote failed: HTTP ${res.status} ${JSON.stringify(body).slice(0, 300)}`,
    );
  }
  const quote = (body as { quote?: { amountOut?: string } }).quote;
  if (!quote?.amountOut) {
    throw new Error(`Uniswap API quote: unexpected body ${JSON.stringify(body).slice(0, 300)}`);
  }
  return { amountOut: quote.amountOut, route: (body as { route?: unknown }).route, source: "uniswap-api" };
}
