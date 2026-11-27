// SPDX-License-Identifier: MIT
/**
 * Verified Sepolia (chainId 11155111) addresses.
 *
 * Sources (all checked 27 Nov 2026):
 * - Uniswap V3 contracts: Uniswap official deployments feed
 *   https://developers.uniswap.org/deployments.json (generated 2026-11-09),
 *   repo https://github.com/Uniswap/contracts — records
 *   v3-uniswapv3factory-sepolia, v3-quoterv2-sepolia, v3-swaprouter02-sepolia.
 * - Tokens: verified on-chain via eth_call on
 *   https://ethereum-sepolia-rpc.publicnode.com (symbol/name/decimals) AND
 *   pool existence via Factory.getPool() for fee tiers 500/3000/10000:
 *   - WETH 0xfff9976782d46cc05630d1f6ebab18b2324d6b14 — WETH9, "Wrapped Ether",
 *     18 decimals, 172k+ holders (sepolia.etherscan.io/token/0xfff99767...d6b14)
 *   - USDC 0x1c7D4b196Cb0C7B01d743Fbc6116a902379C7238 — "USDC", 6 decimals
 *     (Circle USDC on Sepolia)
 *   - DAI 0x68194a729C2450ad26072b3D33ADaCbcef39D574 — "DAI", 18 decimals
 *   Pools WETH/USDC, WETH/DAI (500/3000/10000) and USDC/DAI (3000) all exist
 *   (non-zero getPool results, 27 Nov 2026).
 *
 * NEVER hardcode a token address that has not been verified this way.
 */

export const SEPOLIA_CHAIN_ID = 11155111;

export const SEPOLIA_RPC_URL =
  process.env.SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com";

export const ADDRESSES = {
  // Uniswap V3 (official deployments feed, see header)
  V3_FACTORY: "0x0227628f3F023bb0B980b67D528571c95c6DaC1c",
  QUOTER_V2: "0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3",
  SWAP_ROUTER_02: "0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E",
  NONFUNGIBLE_POSITION_MANAGER: "0x1238536071E1c677A632429e3655c799b22cDA52",
  // Tokens (verified on-chain, see header)
  WETH: "0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14",
  USDC: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
  DAI: "0x68194a729C2450ad26072b3D33ADaCbcef39D574",
} as const;

export const TOKEN_DECIMALS: Record<string, number> = {
  [ADDRESSES.WETH]: 18,
  [ADDRESSES.USDC]: 6,
  [ADDRESSES.DAI]: 18,
};

export const TOKEN_SYMBOLS: Record<string, string> = {
  [ADDRESSES.WETH]: "WETH",
  [ADDRESSES.USDC]: "USDC",
  [ADDRESSES.DAI]: "DAI",
};

export const FEE_TIERS = [500, 3000, 10000] as const;

/** Minimal QuoterV2 ABI — only what the agent uses. */
export const QUOTER_V2_ABI = [
  "function quoteExactInputSingle((address tokenIn, address tokenOut, uint256 amountIn, uint24 fee, uint160 sqrtPriceLimitX96) params) external returns (uint256 amountOut, uint160 sqrtPriceAfterX96, uint32 initializedTicksCrossed, uint256 gasEstimate)",
] as const;

/** Minimal SwapRouter02 ABI — only what the agent uses. */
export const SWAP_ROUTER_02_ABI = [
  "function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params) external payable returns (uint256 amountOut)",
] as const;

export const ERC20_ABI = [
  "function approve(address spender, uint256 amount) external returns (bool)",
  "function allowance(address owner, address spender) external view returns (uint256)",
  "function balanceOf(address account) external view returns (uint256)",
  "function decimals() external view returns (uint8)",
  "function symbol() external view returns (string)",
] as const;
