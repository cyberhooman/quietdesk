/**
 * Live BSC Testnet end-to-end verification & latency/gas proof for QuietDesk on Zama FHEVM.
 *
 * Requires env:
 *   MAKER_KEY=0x...      (funded with ~0.05 tBNB on BSC Testnet)
 *   TAKER_KEY=0x...      (funded with ~0.05 tBNB on BSC Testnet)
 *   WBNB_MOCK=0x...
 *   CWBNB=0x...
 *   QUIET_DESK=0x...
 *
 * Uses official Zama BSC Testnet USDCMock & cUSDCMock and Zama's live testnet relayer (no API key needed).
 */
import fs from "node:fs";
import path from "node:path";
import { createPublicClient, createWalletClient, http, parseUnits } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bscTestnet as viemBscTestnet } from "viem/chains";
import { createConfig } from "@zama-fhe/sdk/viem";
import { ZamaSDK, memoryStorage } from "@zama-fhe/sdk";
import { node } from "@zama-fhe/sdk/node";
import { bscTestnet as zamaBscTestnet } from "@zama-fhe/sdk/chains";

const RPC = process.env.BSC_TESTNET_RPC || "https://data-seed-prebsc-1-s1.bnbchain.org:8545";
const USDC_MOCK = "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC";
const CUSDC_MOCK = "0xbD875FBC6048461f703691793049Da082CeF9e78";
const WBNB_MOCK = process.env.WBNB_MOCK;
const CWBNB = process.env.CWBNB;
const QUIET_DESK = process.env.QUIET_DESK;
const MAKER_KEY = process.env.MAKER_KEY;
const TAKER_KEY = process.env.TAKER_KEY;
const AUDITOR_ADDR = process.env.AUDITOR_ADDR || "0x000000000000000000000000000000000000dEaD";

if (!MAKER_KEY || !TAKER_KEY || !WBNB_MOCK || !CWBNB || !QUIET_DESK) {
  console.error("Missing required env vars: MAKER_KEY, TAKER_KEY, WBNB_MOCK, CWBNB, QUIET_DESK");
  process.exit(1);
}

const ERC20_ABI = [
  { type: "function", name: "mint", stateMutability: "nonpayable", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "bool" }] },
];

const WRAPPER_ABI = [
  { type: "function", name: "wrap", stateMutability: "nonpayable", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "bytes32" }] },
  { type: "function", name: "setOperator", stateMutability: "nonpayable", inputs: [{ type: "address" }, { type: "uint48" }], outputs: [] },
  { type: "function", name: "confidentialBalanceOf", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "bytes32" }] },
];

const DESK_ABI = [
  { type: "function", name: "nextQuoteId", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "nextRfqId", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  {
    type: "function",
    name: "createQuote",
    stateMutability: "nonpayable",
    inputs: [
      { type: "address" }, { type: "address" }, { type: "uint64" },
      { type: "bytes32" }, { type: "bytes32" }, { type: "bytes32" }, { type: "bytes32" }, { type: "bytes" },
    ],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "submitRfq",
    stateMutability: "nonpayable",
    inputs: [{ type: "uint256" }, { type: "bytes32" }, { type: "bytes32" }, { type: "bytes" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "grantAuditAccess",
    stateMutability: "nonpayable",
    inputs: [{ type: "uint256" }, { type: "address" }],
    outputs: [],
  },
  {
    type: "function",
    name: "getReceiptHandles",
    stateMutability: "view",
    inputs: [{ type: "uint256" }],
    outputs: [{ type: "bytes32" }, { type: "bytes32" }, { type: "bytes32" }, { type: "bytes32" }],
  },
];

const SCALE = 1_000_000n;
const publicClient = createPublicClient({ chain: viemBscTestnet, transport: http(RPC) });

function makeActor(pk) {
  const account = privateKeyToAccount(pk);
  const walletClient = createWalletClient({ account, chain: viemBscTestnet, transport: http(RPC) });
  const sdk = new ZamaSDK(
    createConfig({
      chains: [{ ...zamaBscTestnet, network: RPC }],
      publicClient,
      walletClient,
      storage: memoryStorage,
      relayers: { [zamaBscTestnet.id]: node() },
    }),
  );
  return { account, walletClient, sdk };
}

async function sendAndWait(walletClient, params) {
  const t0 = Date.now();
  const hash = await walletClient.writeContract(params);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  return { hash, receipt, ms: Date.now() - t0 };
}

async function main() {
  const maker = makeActor(MAKER_KEY);
  const taker = makeActor(TAKER_KEY);
  const results = {
    network: "BSC Testnet (Chain ID 97)",
    timestamp: new Date().toISOString(),
    contracts: { WBNB_MOCK, CWBNB, USDC_MOCK, CUSDC_MOCK, QUIET_DESK },
    maker: maker.account.address,
    taker: taker.account.address,
    txs: [],
  };

  console.log("Maker:", maker.account.address);
  console.log("Taker:", taker.account.address);

  const until = Math.floor(Date.now() / 1000) + 7 * 86400;

  // 1. Maker mint + wrap 50 WBNB -> cWBNB & approve QuietDesk operator
  console.log("1. Minting & wrapping 50 WBNBMock -> cWBNB for Maker...");
  await sendAndWait(maker.walletClient, { address: WBNB_MOCK, abi: ERC20_ABI, functionName: "mint", args: [maker.account.address, parseUnits("50", 18)] });
  await sendAndWait(maker.walletClient, { address: WBNB_MOCK, abi: ERC20_ABI, functionName: "approve", args: [CWBNB, parseUnits("50", 18)] });
  const wrapWbnb = await sendAndWait(maker.walletClient, { address: CWBNB, abi: WRAPPER_ABI, functionName: "wrap", args: [maker.account.address, parseUnits("50", 18)] });
  await sendAndWait(maker.walletClient, { address: CWBNB, abi: WRAPPER_ABI, functionName: "setOperator", args: [QUIET_DESK, until] });
  results.txs.push({ step: "wrap_cwbnb", hash: wrapWbnb.hash, gasUsed: wrapWbnb.receipt.gasUsed.toString(), ms: wrapWbnb.ms });

  // 2. Taker mint + wrap 50,000 USDCMock -> Zama cUSDCMock & approve QuietDesk operator
  console.log("2. Minting & wrapping 50,000 USDCMock -> Zama cUSDCMock for Taker...");
  await sendAndWait(taker.walletClient, { address: USDC_MOCK, abi: ERC20_ABI, functionName: "mint", args: [taker.account.address, parseUnits("50000", 6)] });
  await sendAndWait(taker.walletClient, { address: USDC_MOCK, abi: ERC20_ABI, functionName: "approve", args: [CUSDC_MOCK, parseUnits("50000", 6)] });
  const wrapUsdc = await sendAndWait(taker.walletClient, { address: CUSDC_MOCK, abi: WRAPPER_ABI, functionName: "wrap", args: [taker.account.address, parseUnits("50000", 6)] });
  await sendAndWait(taker.walletClient, { address: CUSDC_MOCK, abi: WRAPPER_ABI, functionName: "setOperator", args: [QUIET_DESK, until] });
  results.txs.push({ step: "wrap_cusdc", hash: wrapUsdc.hash, gasUsed: wrapUsdc.receipt.gasUsed.toString(), ms: wrapUsdc.ms });

  // 3. Maker posts encrypted blind quote (escrow 50 cWBNB, min 5, max 30, floor $600)
  console.log("3. Encrypting Maker quote bounds via Zama testnet relayer...");
  const tEncQ = Date.now();
  const qEnc = await maker.sdk.encrypt({
    values: [
      { value: 50n * SCALE, type: "euint64" },
      { value: 5n * SCALE, type: "euint64" },
      { value: 30n * SCALE, type: "euint64" },
      { value: 600n * SCALE, type: "euint64" },
    ],
    contractAddress: QUIET_DESK,
    userAddress: maker.account.address,
  });
  const encQuoteMs = Date.now() - tEncQ;
  const quoteId = await publicClient.readContract({ address: QUIET_DESK, abi: DESK_ABI, functionName: "nextQuoteId" });
  const createQ = await sendAndWait(maker.walletClient, {
    address: QUIET_DESK,
    abi: DESK_ABI,
    functionName: "createQuote",
    args: [CWBNB, CUSDC_MOCK, BigInt(until), qEnc.encryptedValues[0], qEnc.encryptedValues[1], qEnc.encryptedValues[2], qEnc.encryptedValues[3], qEnc.inputProof],
  });
  results.txs.push({ step: "create_quote", quoteId: quoteId.toString(), hash: createQ.hash, gasUsed: createQ.receipt.gasUsed.toString(), encryptMs: encQuoteMs, confirmMs: createQ.ms });
  console.log("   Quote #" + quoteId + " live:", createQ.hash);

  // 4. Taker submits MISS RFQ (20 cWBNB @ $595 < $600 floor)
  console.log("4. Submitting live MISS RFQ ($595 bid vs $600 hidden floor)...");
  const missEnc = await taker.sdk.encrypt({
    values: [{ value: 20n * SCALE, type: "euint64" }, { value: 595n * SCALE, type: "euint64" }],
    contractAddress: QUIET_DESK,
    userAddress: taker.account.address,
  });
  const missRfqId = await publicClient.readContract({ address: QUIET_DESK, abi: DESK_ABI, functionName: "nextRfqId" });
  const missTx = await sendAndWait(taker.walletClient, {
    address: QUIET_DESK,
    abi: DESK_ABI,
    functionName: "submitRfq",
    args: [quoteId, missEnc.encryptedValues[0], missEnc.encryptedValues[1], missEnc.inputProof],
  });
  const missLastLog = missTx.receipt.logs[missTx.receipt.logs.length - 1];
  results.txs.push({
    step: "rfq_miss",
    rfqId: missRfqId.toString(),
    hash: missTx.hash,
    gasUsed: missTx.receipt.gasUsed.toString(),
    confirmMs: missTx.ms,
    eventDataBytes: (missLastLog.data.length - 2) / 2,
    logCount: missTx.receipt.logs.length,
  });
  console.log("   MISS RFQ #" + missRfqId + " live:", missTx.hash, "gas:", missTx.receipt.gasUsed.toString());

  // 5. Taker submits HIT RFQ (20 cWBNB @ $620 >= $600 floor -> midpoint $610 -> $12,200 cUSDC)
  console.log("5. Submitting live HIT RFQ ($620 bid vs $600 hidden floor -> midpoint $610)...");
  const tEncR = Date.now();
  const hitEnc = await taker.sdk.encrypt({
    values: [{ value: 20n * SCALE, type: "euint64" }, { value: 620n * SCALE, type: "euint64" }],
    contractAddress: QUIET_DESK,
    userAddress: taker.account.address,
  });
  const encRfqMs = Date.now() - tEncR;
  const hitRfqId = await publicClient.readContract({ address: QUIET_DESK, abi: DESK_ABI, functionName: "nextRfqId" });
  const hitTx = await sendAndWait(taker.walletClient, {
    address: QUIET_DESK,
    abi: DESK_ABI,
    functionName: "submitRfq",
    args: [quoteId, hitEnc.encryptedValues[0], hitEnc.encryptedValues[1], hitEnc.inputProof],
  });
  const hitLastLog = hitTx.receipt.logs[hitTx.receipt.logs.length - 1];
  results.txs.push({
    step: "rfq_hit",
    rfqId: hitRfqId.toString(),
    hash: hitTx.hash,
    gasUsed: hitTx.receipt.gasUsed.toString(),
    encryptMs: encRfqMs,
    confirmMs: hitTx.ms,
    eventDataBytes: (hitLastLog.data.length - 2) / 2,
    logCount: hitTx.receipt.logs.length,
  });
  console.log("   HIT  RFQ #" + hitRfqId + " live:", hitTx.hash, "gas:", hitTx.receipt.gasUsed.toString());

  // 6. Decrypt BOTH receipts via Zama KMS testnet relayer (poll briefly while FHE coprocessor finalizes ciphertexts)
  console.log("6. Decrypting MISS and HIT receipts via Zama KMS testnet relayer...");
  const [mSettled, mBase, mQuote, mPrice] = await publicClient.readContract({ address: QUIET_DESK, abi: DESK_ABI, functionName: "getReceiptHandles", args: [missRfqId] });
  const [hSettled, hBase, hQuote, hPrice] = await publicClient.readContract({ address: QUIET_DESK, abi: DESK_ABI, functionName: "getReceiptHandles", args: [hitRfqId] });

  const decryptInputs = [
    { encryptedValue: mSettled, contractAddress: QUIET_DESK },
    { encryptedValue: mBase, contractAddress: QUIET_DESK },
    { encryptedValue: mQuote, contractAddress: QUIET_DESK },
    { encryptedValue: mPrice, contractAddress: QUIET_DESK },
    { encryptedValue: hSettled, contractAddress: QUIET_DESK },
    { encryptedValue: hBase, contractAddress: QUIET_DESK },
    { encryptedValue: hQuote, contractAddress: QUIET_DESK },
    { encryptedValue: hPrice, contractAddress: QUIET_DESK },
  ];

  const tDec = Date.now();
  let clear;
  for (let attempt = 1; attempt <= 15; attempt++) {
    try {
      clear = await taker.sdk.decryption.decryptValues(decryptInputs);
      break;
    } catch (e) {
      if (attempt === 15) throw e;
      console.log(`   Waiting for Zama coprocessor/KMS (attempt ${attempt}/15): ${e?.message?.slice(0, 120)}`);
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
  const decryptMs = Date.now() - tDec;
  results.decrypted = {
    decryptMs,
    miss: { settled: clear[mSettled], fillBase: String(clear[mBase]), fillQuote: String(clear[mQuote]), clearPrice: String(clear[mPrice]) },
    hit: { settled: clear[hSettled], fillBase: String(clear[hBase]), fillQuote: String(clear[hQuote]), clearPrice: String(clear[hPrice]) },
  };
  console.log("   Decrypted in", decryptMs, "ms:", JSON.stringify(results.decrypted));

  // 7. Selective audit access grant on HIT receipt
  const auditTx = await sendAndWait(maker.walletClient, {
    address: QUIET_DESK,
    abi: DESK_ABI,
    functionName: "grantAuditAccess",
    args: [hitRfqId, AUDITOR_ADDR],
  });
  results.txs.push({ step: "grant_audit", rfqId: hitRfqId.toString(), auditor: AUDITOR_ADDR, hash: auditTx.hash, gasUsed: auditTx.receipt.gasUsed.toString() });

  const outPath = path.resolve(process.cwd(), "..", "docs", "testnet-proof.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2));
  console.log("Saved verified live proof to:", outPath);

  await maker.sdk.terminate();
  await taker.sdk.terminate();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
