# QuietDesk

![QuietDesk cover showing identical BscScan metrics for a filled trade and a missed bid](docs/shots/cover.png)

It is Tuesday afternoon on BNB Chain and Nadia, a treasury lead at a DeFi team, needs to sell 50 BNB for USDC without getting sandwiched on a public pool or price-fished in a Telegram OTC chat. With QuietDesk, Nadia and a buyer settle that block trade at their hidden midpoint in 1 BSC transaction, and a missed bid looks identical to a filled trade on BscScan.

## Links

- **Live App (BSC Testnet):** https://quietdesk-bnb.vercel.app
- **Demo Video (3 min, 60fps):** https://youtu.be/4TIT3FMSsSI
- **Judge Verification Guide (3 minutes):** [JUDGES.md](JUDGES.md)
- **QuietDesk Contract (Chain ID 97):** `0xeA10ce3664546Cc95EbDAf885056A42B33F08Eeb` ([BscScan](https://testnet.bscscan.com/address/0xeA10ce3664546Cc95EbDAf885056A42B33F08Eeb))
- **Zama cUSDCMock (Official BSC Testnet):** `0xbD875FBC6048461f703691793049Da082CeF9e78` ([BscScan](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78))
- **QuietDesk cWBNB (ERC-7984 Wrapper):** `0x36A33a7F54f13D318Aa9BC04c3f222CF4fA6163E` ([BscScan](https://testnet.bscscan.com/address/0x36A33a7F54f13D318Aa9BC04c3f222CF4fA6163E))
- **Live Proof Data:** [docs/testnet-proof.json](docs/testnet-proof.json)

## The problem and the one change

On BNB Smart Chain today, moving a large treasury block forces an ugly choice. Sending 50 or 500 BNB through a public DEX exposes size and slippage to MEV bots before the block closes. Moving to an OTC chat forces one side to speak first. The moment Nadia states her $600 floor, a counterparty can walk away with that number and trade against her elsewhere.

Zero-knowledge proofs do not solve this alone because ZK lets one person prove a statement about their own secret. Matching an OTC trade requires computing a joint result over two strangers' private numbers at the same time.

QuietDesk puts Zama FHEVM at the core of the contract. Nadia escrows real ERC-7984 cWBNB under an encrypted floor price and size range. A taker submits an encrypted size and max bid funded in Zama's official cUSDCMock. Inside 1 atomic BSC transaction, the contract checks crossing, computes the overflow-free midpoint, verifies taker solvency, and executes both ERC-7984 transfers unconditionally. When a bid misses, the contract executes encrypted zero transfers down the exact same FHE circuit.

![QuietDesk landing screen comparing Public BscScan View against Private Counterparty Decrypt](docs/shots/hero.png)

## Live BSC Testnet proof and measured numbers

Every number below was measured directly on live BNB Smart Chain Testnet (Chain ID 97) and with Zama's Foundry HCU meter (`@fhevm/forge 0.14.2`).

| Live BSC Testnet Run | Transaction Hash | Gas Used | On-Chain Logs | Public Event Data | Zama KMS Decrypted Result |
|---|---|---:|---:|---:|---|
| Quote #1 (50 cWBNB, $600 floor) | `0x14d85039...24737` | 1,121,821 | 38 | 0 bytes | Maker escrowed 50.00 cWBNB |
| RFQ #2 (Crossing HIT, $620 bid) | `0x77923c3a...2ca0b` | 2,067,295 | 78 | 0 bytes | Settled YES, 20.00 cWBNB at $610.00 ($12,200 cUSDC) |
| RFQ #3 (Warm MISS, $580 bid) | `0xa8387158...8a5f` | 2,067,295 | 78 | 0 bytes | Settled NO, 0.00 cWBNB, $0.00 |
| RFQ #1 (Cold MISS, $595 bid) | `0x23b4377c...af3b5` | 2,116,529 | 80 | 0 bytes | Settled NO, 0.00 cWBNB, $0.00 |
| Selective Audit Grant (RFQ #2) | `0x1c3629fa...2038a` | 177,685 | 5 | 0 bytes | Auditor reads RFQ #2 only, floor stays locked |

Compare RFQ #2 (a filled $12,200 block trade) with RFQ #3 (a missed $580 bid) on [BscScan Testnet](https://testnet.bscscan.com/tx/0x77923c3a7d8fa20cbed07e7039b6fb74f8339f85e4fae31941f85eb5b592ca0b) and [BscScan Testnet](https://testnet.bscscan.com/tx/0xa83871585921d9eda149bd094d1b961fb4b4fc7c125a6b0cc2af9f3894cb8a5f).

- **Live gas parity:** 2,067,295 gas on the filled trade and 2,067,295 gas on the missed bid. Zero gas difference on live BSC Testnet.
- **Live log parity:** 78 logs on the filled trade and 78 logs on the missed bid, with 0 bytes of unindexed data in `RfqEvaluated`.
- **FHE HCU budget:** 6,544,224 transaction HCU (32.7% of Zama's 20,000,000 cap) and 4,419,000 depth HCU (88.4% of Zama's 5,000,000 cap), with 0 HCU variance across 20 consecutive mixed hits and misses (10 hits, 10 misses) in Foundry.
- **Live timing:** 5.1 seconds BSC Testnet confirmation per RFQ and 12.8 seconds to decrypt 8 encrypted handles across two receipts through Zama's live testnet KMS relayer.
- **Automated tests:** 9 of 9 Foundry tests and 128 of 128 fuzz runs pass locally in 2.1 seconds.

![Interactive FHE circuit preview showing crossing midpoint calculation](docs/shots/simulator-hit.png)

## Where Zama FHE sits in the core flow

Every rule from Zama's Solidity, ERC-7984, and TypeScript guides is wired into the core path:

- **Chain configuration:** `QuietDesk.sol` and `ConfidentialTokenWrapper.sol` inherit `ZamaMultiChainConfig` from `@fhevm/solidity 0.14.9`. No coprocessor or ACL addresses are hardcoded in contract code.
- **Real ERC-7984 custody:** `createQuote` calls `confidentialTransferFrom(msg.sender, address(this), depositReq)` and credits only the returned encrypted handle, never the requested amount. If a maker tries to escrow 500 cWBNB while holding 100, ERC-7984 moves encrypted zero and the quote stores 0 escrow.
- **Overflow-free midpoint and short depth:** In `_evaluateMatch`, inputs are clamped to `1e12` (1,000,000 tokens or $1,000,000 per token) upfront in parallel. The midpoint is computed as `minPrice + ((safeMaxPrice - minPrice) >> 1)` using a 1-bit shift instead of division, and `FHE.mulDiv(safeSize, clearPrice, 1_000_000)` computes exact quote notional without wrapping.
- **Anti-grief solvency gate:** Because ERC-7984 silently moves encrypted zero when a sender lacks balance, `submitRfq` pulls `cUSDCMock` directly from `msg.sender` to the maker and checks `ebool settled = FHE.gt(paidQuote, 0)`. An underfunded taker gets 0 cWBNB and leaves the maker's escrow untouched.
- **Scoped client encryption and decryption:** The React frontend uses `@zama-fhe/sdk 3.9.2` and `@zama-fhe/react-sdk 3.9.2` with the built-in `bscTestnet` preset and `web()` worker relayer. Decryption permits are requested only on user click and scoped strictly to `QuietDesk`, `cUSDCMock`, and `cWBNB` with a 1-day TTL.

![Interactive circuit verifying an underfunded taker grief attempt moves zero tokens](docs/shots/simulator-grief.png)

## Confidentiality model and honest limits

What stays encrypted on chain and who can read it:

- **Maker floor price, size bounds, and remaining escrow (`euint64`):** Readable only by the maker via Zama ACL. Never readable by the taker or an auditor.
- **Taker size and max bid (`euint64`):** Encrypted in the browser via Zama WASM and evaluated ephemerally inside `submitRfq`. Never stored in plaintext.
- **Match result (`ebool`), delivered amounts, and midpoint price (`euint64`):** Readable only by the maker and taker, plus an optional auditor granted access to one single RFQ via `grantAuditAccess(rfqId, auditor)`.
- **Public metadata (explicitly public):** Wallet addresses (maker and taker), token pair addresses, quote expiry, and block timestamps remain public on BNB Smart Chain.
- **Testnet scope:** `WBNBMock` and Zama's `USDCMock` are testnet mocks. The interactive FHE circuit tab runs locally in the browser so judges can inspect every gate without a wallet, while the Live BSC Testnet Desk tab runs real FHEVM transactions on Chain ID 97.

![Live BSC Testnet Desk interface connected to Chain ID 97](docs/shots/live-desk.png)

![Confidentiality threat model, HCU benchmark table, and live BSC Testnet contract addresses](docs/shots/threat-model.png)

## How to run and verify in 1 minute

Run the full Foundry FHEVM test suite and 20-RFQ HCU benchmark locally with zero network keys:

```bash
cd contracts
npm install --legacy-peer-deps
forge test -vv
```

Run the React web app locally:

```bash
cd app
pnpm install
pnpm dev
```

Or open the live app directly on BSC Testnet, switch to the Live BSC Testnet Desk tab, click Mint & Shield 50k on Zama's `cUSDCMock`, approve QuietDesk as operator, and submit a blind RFQ against live Quote #1.

## Path to mainnet and what was cut

QuietDesk targets BNB Smart Chain mainnet when Zama Protocol goes live on BSC mainnet in Q1 2027. Because `QuietDesk.sol` already inherits `ZamaMultiChainConfig`, moving to BSC mainnet (Chain ID 56) requires zero contract rewrites, only pointing the UI to mainnet ERC-7984 wrappers (such as confidential USDT and confidential WBNB) and adding a backend relayer proxy for the mainnet relayer API key.

Cut on day one to finish one job cleanly: multi-maker orderbook routing, margin trading, cross-chain bridges, and off-chain chat servers.
