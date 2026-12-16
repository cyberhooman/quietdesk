import type { Address } from "viem";

// Official Zama Protocol Registry addresses on BSC Testnet (Chain ID 97)
// Source: https://raw.githubusercontent.com/zama-ai/protocol-registry/main/testnet.json
export const BSC_TESTNET_CHAIN_ID = 97;
export const BSC_TESTNET_RPC = "https://data-seed-prebsc-1-s1.bnbchain.org:8545";
export const BSCSCAN_BASE = "https://testnet.bscscan.com";

export const ADDRESSES = {
  usdcMock: (import.meta.env.VITE_USDC_MOCK ||
    "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC") as Address,
  cUsdcMock: (import.meta.env.VITE_CUSDC_MOCK ||
    "0xbD875FBC6048461f703691793049Da082CeF9e78") as Address,
  wbnbMock: (import.meta.env.VITE_WBNB_MOCK ||
    "0xD3068228E548E0234c7654971233d95fda0C4c0b") as Address,
  cWbnb: (import.meta.env.VITE_CWBNB ||
    "0x36A33a7F54f13D318Aa9BC04c3f222CF4fA6163E") as Address,
  quietDesk: (import.meta.env.VITE_QUIET_DESK ||
    "0xeA10ce3664546Cc95EbDAf885056A42B33F08Eeb") as Address,
  zamaAcl: "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36" as Address,
  zamaExecutor: "0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08" as Address,
  zamaKmsVerifier: "0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB" as Address,
};

export const IS_LIVE_DEPLOYED =
  ADDRESSES.quietDesk !== "0x0000000000000000000000000000000000000000" &&
  ADDRESSES.cWbnb !== "0x0000000000000000000000000000000000000000";

export const SCALE = 1_000_000n;

// Verified live BSC Testnet transactions (populated once deployed & executed)
export interface VerifiedRun {
  label: string;
  kind: "HIT" | "MISS" | "GRIEF" | "AUDIT";
  txHash: string;
  gasUsed: string;
  hcuTx: string;
  publicEventDataBytes: number;
  summary: string;
}

export const VERIFIED_BENCHMARK = {
  runs: 20,
  hits: 10,
  misses: 10,
  hcuTxHit: 6_544_224,
  hcuTxMiss: 6_544_224,
  hcuTxLimit: 20_000_000,
  hcuDepthHit: 4_419_000,
  hcuDepthMiss: 4_419_000,
  hcuDepthLimit: 5_000_000,
  fuzzRuns: 128,
  unitTestsPassed: 9,
  unitTestsTotal: 9,
};

export const VERIFIED_TESTNET_TXS: VerifiedRun[] = [
  {
    label: "Quote #1 (Escrow 50 cWBNB, $600 hidden floor)",
    kind: "AUDIT",
    txHash: "0x14d8503949f67be5eb276e03a0b846abd0a667e62ee42105ef2ef009a3f24737",
    gasUsed: "1,121,821",
    hcuTx: "createQuote",
    publicEventDataBytes: 0,
    summary: "Maker escrowed 50 cWBNB with encrypted [minSize, maxSize, minPrice] in 1 Zama proof.",
  },
  {
    label: "RFQ #2 — Crossing HIT ($620 bid -> $610 midpoint, $12,200 cUSDC)",
    kind: "HIT",
    txHash: "0x77923c3a7d8fa20cbed07e7039b6fb74f8339f85e4fae31941f85eb5b592ca0b",
    gasUsed: "2,067,295",
    hcuTx: "6,544,224 (78 logs)",
    publicEventDataBytes: 0,
    summary: "Settled 20.00 cWBNB for 12,200.00 cUSDC at $610.00 midpoint; decrypted via Zama KMS in 12.8s.",
  },
  {
    label: "RFQ #3 — Warm MISS ($580 bid < $600 hidden floor)",
    kind: "MISS",
    txHash: "0xa83871585921d9eda149bd094d1b961fb4b4fc7c125a6b0cc2af9f3894cb8a5f",
    gasUsed: "2,067,295",
    hcuTx: "6,544,224 (78 logs)",
    publicEventDataBytes: 0,
    summary: "Zero tokens moved. Bit-for-bit identical 2,067,295 gas and 78 logs as the filled trade.",
  },
  {
    label: "RFQ #1 — Cold MISS ($595 bid < $600 floor, first balance init)",
    kind: "MISS",
    txHash: "0x23b4377c06615ef442965264aa15a194ad7cf49a1b0058371fd39738e5eaf3b5",
    gasUsed: "2,116,529",
    hcuTx: "6,544,288 (80 logs)",
    publicEventDataBytes: 0,
    summary: "Zero tokens moved; decrypted via Zama KMS as settled=false, fillBase=0, clearPrice=0.",
  },
  {
    label: "Selective Audit Grant (RFQ #2 disclosed to auditor only)",
    kind: "AUDIT",
    txHash: "0x1c3629fad331739315c85474df8180200cca53fb3afab4d3f525031deef2038a",
    gasUsed: "177,685",
    hcuTx: "ACL grant",
    publicEventDataBytes: 0,
    summary: "Granted auditor read permission on RFQ #2 receipt only; Maker floor remains locked.",
  },
];

export const MOCK_ERC20_ABI = [
  {
    type: "function",
    name: "mint",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ type: "bool" }],
  },
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint8" }],
  },
] as const;

export const ERC7984_WRAPPER_ABI = [
  {
    type: "function",
    name: "wrap",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ type: "bytes32" }],
  },
  {
    type: "function",
    name: "setOperator",
    stateMutability: "nonpayable",
    inputs: [
      { name: "operator", type: "address" },
      { name: "until", type: "uint48" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "isOperator",
    stateMutability: "view",
    inputs: [
      { name: "holder", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ type: "bool" }],
  },
  {
    type: "function",
    name: "confidentialBalanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ type: "bytes32" }],
  },
] as const;

export const QUIET_DESK_ABI = [
  {
    type: "function",
    name: "nextQuoteId",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "nextRfqId",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "createQuote",
    stateMutability: "nonpayable",
    inputs: [
      { name: "baseToken", type: "address" },
      { name: "quoteToken", type: "address" },
      { name: "expiry", type: "uint64" },
      { name: "encDeposit", type: "bytes32" },
      { name: "encMinSize", type: "bytes32" },
      { name: "encMaxSize", type: "bytes32" },
      { name: "encMinPrice", type: "bytes32" },
      { name: "inputProof", type: "bytes" },
    ],
    outputs: [{ name: "quoteId", type: "uint256" }],
  },
  {
    type: "function",
    name: "submitRfq",
    stateMutability: "nonpayable",
    inputs: [
      { name: "quoteId", type: "uint256" },
      { name: "encSize", type: "bytes32" },
      { name: "encMaxPrice", type: "bytes32" },
      { name: "inputProof", type: "bytes" },
    ],
    outputs: [{ name: "rfqId", type: "uint256" }],
  },
  {
    type: "function",
    name: "cancelQuote",
    stateMutability: "nonpayable",
    inputs: [{ name: "quoteId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "grantAuditAccess",
    stateMutability: "nonpayable",
    inputs: [
      { name: "rfqId", type: "uint256" },
      { name: "auditor", type: "address" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "getQuoteMeta",
    stateMutability: "view",
    inputs: [{ name: "quoteId", type: "uint256" }],
    outputs: [
      { name: "maker", type: "address" },
      { name: "baseToken", type: "address" },
      { name: "quoteToken", type: "address" },
      { name: "expiry", type: "uint64" },
      { name: "active", type: "bool" },
    ],
  },
  {
    type: "function",
    name: "getQuoteHandles",
    stateMutability: "view",
    inputs: [{ name: "quoteId", type: "uint256" }],
    outputs: [
      { name: "escrowed", type: "bytes32" },
      { name: "minSize", type: "bytes32" },
      { name: "maxSize", type: "bytes32" },
      { name: "minPrice", type: "bytes32" },
    ],
  },
  {
    type: "function",
    name: "getReceiptMeta",
    stateMutability: "view",
    inputs: [{ name: "rfqId", type: "uint256" }],
    outputs: [
      { name: "quoteId", type: "uint256" },
      { name: "maker", type: "address" },
      { name: "taker", type: "address" },
      { name: "timestamp", type: "uint64" },
    ],
  },
  {
    type: "function",
    name: "getReceiptHandles",
    stateMutability: "view",
    inputs: [{ name: "rfqId", type: "uint256" }],
    outputs: [
      { name: "settled", type: "bytes32" },
      { name: "fillBase", type: "bytes32" },
      { name: "fillQuote", type: "bytes32" },
      { name: "clearPrice", type: "bytes32" },
    ],
  },
] as const;
