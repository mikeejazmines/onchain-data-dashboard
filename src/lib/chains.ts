export type ChainCategory = "L1" | "EVM L2" | "Alt-VM";
export type RpcProtocol = "evm" | "solana" | "tron" | "sui";

export interface TrackedChainConfig {
  slug: string;
  name: string;
  llamaName: string;
  category: ChainCategory;
  protocol: RpcProtocol;
  nativeSymbol: string;
  coinGeckoId: string;
  gasUnitLabel: string;
  envVar: string;
  publicRpcUrls: string[];
  transferAssumptions: string;
  evmGasUnits?: number;
}

export const TRACKED_CHAINS: readonly TrackedChainConfig[] = [
  {
    slug: "ethereum",
    name: "Ethereum",
    llamaName: "Ethereum",
    category: "L1",
    protocol: "evm",
    nativeSymbol: "ETH",
    coinGeckoId: "coingecko:ethereum",
    gasUnitLabel: "gwei",
    envVar: "RPC_URL_ETHEREUM",
    publicRpcUrls: [
      "https://ethereum-rpc.publicnode.com",
      "https://1rpc.io/eth",
    ],
    transferAssumptions: "ERC-20 transfer (65,000 gas)",
    evmGasUnits: 65_000,
  },
  {
    slug: "tron",
    name: "Tron",
    llamaName: "Tron",
    category: "Alt-VM",
    protocol: "tron",
    nativeSymbol: "TRX",
    coinGeckoId: "coingecko:tron",
    gasUnitLabel: "sun/energy",
    envVar: "RPC_URL_TRON",
    publicRpcUrls: ["https://api.trongrid.io"],
    transferAssumptions:
      "TRC-20 transfer to active address (65,000 energy + 345 bandwidth, unstaked burn)",
  },
  {
    slug: "bsc",
    name: "BNB Chain",
    llamaName: "BSC",
    category: "L1",
    protocol: "evm",
    nativeSymbol: "BNB",
    coinGeckoId: "coingecko:binancecoin",
    gasUnitLabel: "gwei",
    envVar: "RPC_URL_BSC",
    publicRpcUrls: [
      "https://bsc-rpc.publicnode.com",
      "https://1rpc.io/bnb",
    ],
    transferAssumptions: "BEP-20 transfer (65,000 gas)",
    evmGasUnits: 65_000,
  },
  {
    slug: "solana",
    name: "Solana",
    llamaName: "Solana",
    category: "Alt-VM",
    protocol: "solana",
    nativeSymbol: "SOL",
    coinGeckoId: "coingecko:solana",
    gasUnitLabel: "microlamports/CU",
    envVar: "RPC_URL_SOLANA",
    publicRpcUrls: [
      "https://api.mainnet-beta.solana.com",
      "https://solana-rpc.publicnode.com",
    ],
    transferAssumptions:
      "SPL token transfer (5,000 lamports base + p50 priority fee over 50,000 CU)",
  },
  {
    slug: "base",
    name: "Base",
    llamaName: "Base",
    category: "EVM L2",
    protocol: "evm",
    nativeSymbol: "ETH",
    coinGeckoId: "coingecko:ethereum",
    gasUnitLabel: "gwei",
    envVar: "RPC_URL_BASE",
    publicRpcUrls: [
      "https://base-rpc.publicnode.com",
      "https://mainnet.base.org",
    ],
    transferAssumptions: "ERC-20 transfer (65,000 L2 execution gas)",
    evmGasUnits: 65_000,
  },
  {
    slug: "arbitrum",
    name: "Arbitrum",
    llamaName: "Arbitrum",
    category: "EVM L2",
    protocol: "evm",
    nativeSymbol: "ETH",
    coinGeckoId: "coingecko:ethereum",
    gasUnitLabel: "gwei",
    envVar: "RPC_URL_ARBITRUM",
    publicRpcUrls: [
      "https://arbitrum-one-rpc.publicnode.com",
      "https://arb1.arbitrum.io/rpc",
    ],
    transferAssumptions: "ERC-20 transfer (65,000 L2 execution gas)",
    evmGasUnits: 65_000,
  },
  {
    slug: "polygon",
    name: "Polygon",
    llamaName: "Polygon",
    category: "EVM L2",
    protocol: "evm",
    nativeSymbol: "POL",
    coinGeckoId: "coingecko:polygon-ecosystem-token",
    gasUnitLabel: "gwei",
    envVar: "RPC_URL_POLYGON",
    publicRpcUrls: [
      "https://polygon.drpc.org",
      "https://1rpc.io/matic",
    ],
    transferAssumptions: "ERC-20 transfer (65,000 gas)",
    evmGasUnits: 65_000,
  },
  {
    slug: "avalanche",
    name: "Avalanche",
    llamaName: "Avalanche",
    category: "L1",
    protocol: "evm",
    nativeSymbol: "AVAX",
    coinGeckoId: "coingecko:avalanche-2",
    gasUnitLabel: "gwei",
    envVar: "RPC_URL_AVALANCHE",
    publicRpcUrls: [
      "https://avalanche-c-chain-rpc.publicnode.com",
      "https://api.avax.network/ext/bc/C/rpc",
    ],
    transferAssumptions: "ERC-20 transfer on C-Chain (65,000 gas)",
    evmGasUnits: 65_000,
  },
  {
    slug: "optimism",
    name: "OP Mainnet",
    llamaName: "OP Mainnet",
    category: "EVM L2",
    protocol: "evm",
    nativeSymbol: "ETH",
    coinGeckoId: "coingecko:ethereum",
    gasUnitLabel: "gwei",
    envVar: "RPC_URL_OPTIMISM",
    publicRpcUrls: [
      "https://optimism-rpc.publicnode.com",
      "https://mainnet.optimism.io",
    ],
    transferAssumptions: "ERC-20 transfer (65,000 L2 execution gas)",
    evmGasUnits: 65_000,
  },
  {
    slug: "sui",
    name: "Sui",
    llamaName: "Sui",
    category: "Alt-VM",
    protocol: "sui",
    nativeSymbol: "SUI",
    coinGeckoId: "coingecko:sui",
    gasUnitLabel: "MIST",
    envVar: "RPC_URL_SUI",
    publicRpcUrls: ["https://graphql.mainnet.sui.io/graphql"],
    transferAssumptions:
      "Standard coin transfer (2,000 computation units at epoch reference gas price + net storage)",
  },
] as const;

export const ISSUER_BUCKETS = [
  "USDT",
  "USDC",
  "DAI/USDS",
  "USDe",
  "Other",
] as const;

export type IssuerBucket = (typeof ISSUER_BUCKETS)[number];

export const ISSUER_DISPLAY_NAMES: Record<IssuerBucket, string> = {
  USDT: "Tether (USDT)",
  USDC: "Circle (USDC)",
  "DAI/USDS": "Sky (DAI & USDS)",
  USDe: "Ethena (USDe)",
  Other: "Other USD Issuers",
};

export const TRACKED_ISSUER_LLAMA_IDS: Record<
  "usdt" | "usdc" | "dai" | "usds" | "usde",
  string
> = {
  usdt: "1",
  usdc: "2",
  dai: "5",
  usds: "209",
  usde: "146",
};

export function classifyIssuerBucket(symbol: string, id?: string): IssuerBucket {
  const normalized = symbol.trim().toUpperCase();
  if (id === "1" || normalized === "USDT") return "USDT";
  if (id === "2" || normalized === "USDC") return "USDC";
  if (id === "5" || id === "209" || normalized === "DAI" || normalized === "USDS") {
    return "DAI/USDS";
  }
  if (id === "146" || normalized === "USDE") return "USDe";
  return "Other";
}
