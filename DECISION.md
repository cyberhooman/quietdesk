# BNB Privacy Hackathon (HackQuest): event screen and idea gate

Pages read 16 Dec 2026 in Chrome:
- https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon (Overview, Prizes & Judging, Schedule, Resource, Project Gallery pages 1-3)
- Official Zama protocol registry: https://raw.githubusercontent.com/zama-ai/protocol-registry/main/testnet.json
- Official Zama agent skills: https://github.com/zama-ai/skills

## The event

- **Host:** BNB Chain on HackQuest (online).
- **Timeline (WIB / UTC+7):**
  - Opened: 15 Dec 2026 19:00 WIB
  - Submission deadline: **16 Jan 2027 06:59 WIB** (15 Jan 23:59 UTC — 30 days)
  - Reward announcement: **23 Jan 2027 06:59 WIB** (7 days after close)
- **Prize pool:** **$65,000 USD** across 9 sponsor-judged tracks:
  - **Zama — Confidential Onchain Finance:** **$10,000 cUSDT** across **5 winners** (`3,500 / 2,500 / 2,000 / 1,000 / 1,000 cUSDT`). **Live Zama developer office hours: Tuesday, 22 Dec 2026 at 10:00 UTC (17:00 WIB)** (`https://luma.com/zama-bnb-workshop`).
  - NEAR Intents ($10,000), Shielded Labs x NoirWallet ($10,000), AnomaPay ($10,000), Nym ($10,000), Flap ($5,000), Four.meme ($5,000: 3k/2k), Privacy Pools ($2,500), Hinkal ($2,500).
- **Mandatory HackQuest submission links (all 4):**
  1. Public GitHub codebase (smart contract + frontend + docs/tests)
  2. Live app website (functioning BSC testnet deployment + live web demo)
  3. X post / thread introducing the product
  4. 3-minute video pitch
- **Zama track judging criteria (5 pillars):**
  1. Use case — Show what becomes possible when financial data stays confidential.
  2. Confidentiality design — Explain what stays encrypted and who can decrypt it.
  3. Functionality — Demonstrate the full application on BNB Smart Chain testnet.
  4. User experience — Make encrypted state straightforward to use.
  5. Mainnet readiness — Show clean, tested, documented code and a clear path to production.

## Field & gallery audit (16 Dec 2026, day 1 of 31)

- **Total registrants:** ~210 (~42 expected submissions across all 9 tracks at 0.20 rate).
- **Gallery right now:** 34-36 projects across 3 pages total (~3-5 projects per track).
- **Why Zama ($10k, 5 prizes) beats Nym ($10k, allocation pending):**
  - Zama has **5 guaranteed prize slots** (`3.5k / 2.5k / 2k / 1k / 1k cUSDT`). Even if total registrants quadruple to 800 (~160 submissions across 9 tracks = ~20-25 in Zama), that is **~4-5 entries per prize** (well under our 20/prize limit).
  - Zama has **scheduled live office hours on 22 Dec** (direct judge/sponsor contact to review our hero & architecture 3 weeks before deadline — fixing the Pact lesson).
  - Nym already has 4 near-identical BSC RPC mixnet router entries on Day 1 (`Nymlane`, `Stealth RPC Agent`, `VeilRoute`, `VeilRoute BNB`) and its prize split is unannounced.
- **What is ALREADY crowded in Zama (DO NOT BUILD):**
  - Confidential Payroll: **4 entries** (`PayVeil`, `SealedPay`, `SealedPayroll`, `Confidential Creator Payroll`)
  - Sealed-bid Auctions: **2 entries** (`SealedBid FHE`, `Quietfill`)
  - Prediction Markets: **2 entries** (`Duga Confidential`, `Dragon Sealed Judgment`)
- **Wide-open gaps in Zama (0 entries in gallery):**
  - Confidential OTC / Dark Midpoint RFQ block trades
  - Confidential lending with hidden liquidation thresholds
  - Confidential treasury spend-cap policies

## Verified BSC Testnet Zama Stack (checked 16 Dec 2026)

From `zama-ai/protocol-registry/main/testnet.json` and live `cast call` on BSC Testnet (Chain ID `97`, RPC `https://data-seed-prebsc-1-s1.bnbchain.org:8545`):
- `BNB_CONFIDENTIAL_USDC_MOCK` (`cUSDCMock`): `0xbD875FBC6048461f703691793049Da082CeF9e78` (6 decimals, ERC-7984 confidential wrapper)
- Underlying `USDCMock`: `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC` (6 decimals)
- `BNB_TOKEN_WRAPPER_REGISTRY`: `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43`
- `BNB_ACL_HOST`: `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`
- `BNB_FHEVM_EXECUTOR`: `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08`
- `BNB_HCU_LIMIT`: `0x7bDfa66E82659de3e47C6bc69E97B82f7142441E`
- `BNB_INPUT_VERIFIER`: `0xDd378841F0125656b97818d9d371e1027Df4c424`
- `BNB_KMS_VERIFIER`: `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB`
- `BNB_PROTOCOL_CONFIG`: `0xC320dd3d4e15D8E4c20dff42fE09Aa936A88b3ED`
- **Solidity tooling:** Foundry `1.8.4` already installed in `D:\tools\foundry`. Official Zama Foundry stack uses `@fhevm/solidity@^0.14.9` (`ZamaBscConfig`), `@fhevm/forge@^0.14.1` (`TestFhevm` + `FhevmHCUMeter`), `@openzeppelin/confidential-contracts` (`ERC7984` / `ERC7984ERC20Wrapper`).
- **Frontend SDK:** `@zama-fhe/sdk` + `@zama-fhe/react-sdk` with built-in `bscTestnet` preset (do NOT use deprecated `@zama-fhe/relayer-sdk`).

## Candidate Ideas (Zama Track)

| # | Idea | One job |
|---|---|---|
| A | **QuietDesk (Constant-Time Blind Midpoint OTC RFQ Desk).** Maker escrows encrypted `cWBNB` (ERC-7984) with encrypted `(minSize, maxSize, minPrice)`. Taker submits an encrypted `(size, maxPrice)` RFQ funded in Zama's live `cUSDCMock`. Inside ONE atomic BSC transaction, FHE checks bounds + price crossing + actual `confidentialTransferFrom` solvency, computes midpoint `(makerMin + takerMax) >> 1`, and settles either the exact fill or encrypted `0` via `FHE.select`. Hit and miss look identical on BscScan (constant HCU/gas, zero reserve-price fishing). Parties decrypt their own receipt via EIP-712 permit and can selectively `FHE.allow` an auditor for one settled trade. | Match and atomically settle an OTC block trade in `cUSDC` at the hidden midpoint without leaking reserve prices, size, or even whether the RFQ crossed. |
| B | **HushLend (Confidential Lending Vault with Hidden Liquidation Prices).** Borrow `cUSDCMock` against encrypted `cWBNB` collateral so MEV bots cannot see position sizes or liquidation thresholds. Solvency is evaluated in FHE against a price feed; unhealthy positions reveal a 1-bit `isLiquidatable` flag via KMS proof for liquidation. | Borrow `cUSDC` against BNB without publishing your liquidation price to MEV hunters. |
| C | **BlindCap (Confidential Agent Spend-Policy Vault).** Fund a `cUSDCMock` vault with encrypted daily and per-payment limits so an AI agent can pay merchants without anyone seeing total balance or remaining cap. | Enforce encrypted spend limits on an agent's `cUSDC` treasury without leaking the budget. |

## Gate Score (CLAUDE.md)

| Gate | A: QuietDesk (Blind Midpoint OTC) | B: HushLend (Private Liquidation) | C: BlindCap (Agent Spend Cap) |
|---|---|---|---|
| 1. Field <= 20/prize | **PASS.** ~4-8 entries/prize in Zama track (5 prizes) | **PASS** | **PASS** |
| 2. Sponsor tech in core flow | **PASS.** Joint FHE computation across TWO strangers' encrypted inputs (`FHE.ge`, `FHE.le`, `FHE.add`, `FHE.shr`, `FHE.mulDiv`, `FHE.select`) + real ERC-7984 `cUSDCMock` settlement in 1 tx. Impossible with ZK alone | **PASS.** FHE solvency math + async KMS public decrypt | **PASS.** FHE cap check + ERC-7984 transfer |
| 3. Tool for sponsor's users | **PASS.** Directly serves BNB Chain treasuries, market makers, and OTC desks using `cUSDC` (Zama's Q1 2027 BNB Chain thesis) | **PASS.** BNB Chain DeFi borrowers | **PASS.** Agent/treasury teams |
| 4. Named buyer + before/after in shot 1 | **PASS.** A BNB Chain DAO treasury operator swapping 50,000 USDC of BNB. Before: PancakeSwap leaks order to MEV / Telegram OTC exposes reserve floor. After: 1 atomic Dark RFQ tx settles at hidden midpoint; BscScan sees identical ciphertexts on hit & miss | **PASS.** Venus/Lista borrower hunted at public liquidation price vs hidden threshold | **WEAKER.** Harder to show visually in screenshot 1 |
| 5. One job done in time | **PASS.** 1-tx atomic match & settle, no oracle or async KMS liquidation race. Cut on day 1: multi-hop AMM, orderbook across N makers, leverage, cross-chain | **TIGHTER.** Needs oracle + 2-step async KMS `publicDecrypt` + `FHE.checkSignatures` liquidation loop | **PASS** |
| 6. Live run + 3 measured numbers | **PASS.** Live BSC Testnet txs + Foundry `FhevmHCUMeter`: (1) HCU & BSC gas on hit vs miss (proving constant-time indistinguishability), (2) live BSC Testnet settlement time (s) and decrypt latency (s), (3) 0 leaked bits across N=20 hit/miss trades on BscScan calldata/event diff | **PASS.** HCU per borrow/check/liquidate + testnet latency | **PASS.** HCU + latency |
| 7. New idea | **PASS.** 0 confidential OTC / midpoint RFQ desks in gallery | **PASS.** 0 lending vaults in gallery | **WEAKER.** Adjacent to `VeilAgent` / `ShadeVault` / `MARC` |
| 8. Team | **MISS (solo = 0.80x).** Mitigated by aiming at sponsor-judged track (solo wins track prizes at 1.0x parity in ROOT_SYSTEM) | **MISS (solo)** | **MISS (solo)** |
| 9. Past winners | **PASS.** Past Zama winners rewarded clean real-custody ERC-7984 finance apps with strong confidentiality models (DripPay, Paychain, SaveToday) | **PASS** | **PASS** |

## Recommendation: PICK A (QuietDesk — Blind Midpoint OTC RFQ Desk on Zama FHE + `cUSDCMock`)

Why A beats B and C:
1. **Unique FHE superpower:** ZK proves facts about *one* party's secret. QuietDesk computes a **joint clearing price and atomic swap over TWO strangers' encrypted secrets** with zero trusted matcher — something only FHE can do on-chain.
2. **True hit/miss indistinguishability in 1 transaction:** `FHE.select` + ERC-7984 zero-transfer + anti-grief return-value solvency check (`FHE.eq(paidQuote, requiredQuote)`) settle cleanly in ONE BSC tx with zero async KMS callback risk, while making a filled trade and a missed RFQ indistinguishable on BscScan!
3. **Zero gallery overlap:** 0 confidential OTC desks exist in the gallery (vs 4 payrolls, 2 auctions, 2 prediction markets, 4 Nym RPC routers).
4. **Live Zama office hours fit:** We can deploy the live BSC Testnet prototype + cover hero BEFORE **Tuesday 22 Dec 17:00 WIB** and ask Zama's engineers for direct feedback on our HCU profile and confidentiality model.

## Cut on day one (Gate Item 5)

- Multi-maker orderbook matching / partial fills across multiple quotes
- Multi-hop DEX routing or PancakeSwap hooks
- Margin / leverage / perpetuals / options
- Cross-chain bridging or fiat ramps
- User accounts, chat rooms, or off-chain matching servers

## Build Plan (16 Dec 2026 - 14 Jan 2027, submit by 15 Jan)

1. **Day-1 Kill Check (today, 16 Dec):**
   - Scaffold Foundry project in `bnb-privacy/contracts` using `@fhevm/solidity 0.14.9`, `@fhevm/forge 0.14.1`, and OpenZeppelin Confidential Contracts (`ERC7984`, `ERC7984ERC20Wrapper`).
   - Verify `forge test` passes locally with real `FhevmHCUMeter` output for our exact `QuietDesk` blind midpoint matching math (`FHE.ge`, `FHE.le`, `FHE.add`, `FHE.shr`, `FHE.mulDiv`, `FHE.select`, `confidentialTransferFrom` solvency check).
   - Verify BSC Testnet `USDCMock` / `cUSDCMock` wrapping + live BSC Testnet deployment & `@zama-fhe/sdk` `bscTestnet` encrypt/decrypt path.
   - **Kill condition:** If `@fhevm/forge` or BSC Testnet Zama relayer cannot encrypt/settle/decrypt on Chain ID 97, diagnose immediately or pivot before building UI.
2. **Smart Contracts & Security Proof (Days 1-2):**
   - `QuietDesk.sol` (inherits `ZamaBscConfig`, `ReentrancyGuard`): quote creation with real `ERC-7984` escrow, 1-tx blind midpoint RFQ settlement with anti-grief return-value solvency verification, quote cancellation/withdrawal of remaining encrypted escrow, selective per-trade auditor grant (`grantAuditAccess`), strict ACL hygiene (`allowThis`, `allow`).
   - `ConfidentialWBNB.sol` (`ERC7984ERC20Wrapper` around mintable `WBNBMock` for BSC Testnet demo, paired directly with Zama's official `cUSDCMock` `0xbD875FBC6048461f703691793049Da082CeF9e78`).
   - Full Foundry test suite: hit at midpoint, miss on price (low bid), miss on size (too small/large), underfunded taker grief test (0 stolen, escrow intact!), maker cancel/withdraw, auditor selective disclosure, fuzz tests, and `FhevmHCUMeter` gas+HCU comparison (`hit` vs `miss`).
3. **Live BSC Testnet Deploy & Real Measurements (Days 2-3):**
   - Deploy `WBNBMock`, `cWBNB`, and `QuietDesk` (pointing at Zama's official `cUSDCMock`) to BSC Testnet (Chain ID 97) with verified contract source on BscScan.
   - Run real live BSC Testnet hit + miss RFQ transactions and record actual gas, HCU, latency, and raw BscScan calldata/event diffs.
4. **Cover-First Web App & `JUDGES.md` (Days 3-5):**
   - Next.js / React + `@zama-fhe/sdk` (`bscTestnet`) deployed live on Vercel.
   - Screen 1 hero (`STUDY_ELPABL0` format): 4-word headline, live measured numbers (`0 leaked bits`, exact HCU & hit/miss gas parity from BSC Testnet), and side-by-side **"What BscScan Sees" vs "What Counterparties Decrypt"**.
   - Guided 3-minute judge flow (`JUDGES.md`): 1-click faucet mint (`USDCMock` & `WBNBMock`), wrap to `cUSDCMock` & `cWBNB`, post encrypted quote, submit encrypted RFQ, click to sign scoped EIP-712 permit and decrypt private receipt, verify BscScan tx links, plus optional auditor reveal.
5. **Zama Office Hours Check-in (22 Dec 17:00 WIB):**
   - User attends `https://luma.com/zama-bnb-workshop`, shares live URL & hero with Zama engineers, applies any feedback!
6. **Submission Assets & `subcheck.py` PASS:**
   - 800+ word README (human voice, no AI words/semicolons/em-dashes), 5+ embedded real screenshots, custom 1600x900 thumbnail, 3-minute demo video (`>= 162s` of `180s` allowed), `python winners/subcheck.py` PASS, X thread draft, HackQuest submit.
