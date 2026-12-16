# QuietDesk: HackQuest Submission Checklist (BNB Privacy Hackathon - Zama Track)

Due: **16 Jan 2027 06:59 WIB** (15 Jan 23:59 UTC). Results: **23 Jan 2027 06:59 WIB**.
Track: **Zama - Confidential Onchain Finance ($10,000 cUSDT across 5 winners: 3,500 / 2,500 / 2,000 / 1,000 / 1,000 cUSDT)**.

## Zama Developer Office Hours (HIGH-IMPACT STEP)

- **When:** Tuesday, 22 Dec 2026 at 10:00 UTC (**17:00 WIB**)
- **Register:** https://luma.com/zama-bnb-workshop
- **What to show the Zama engineers (2 minutes):**
  1. Open `https://quietdesk-bnb.vercel.app` and point at the live BSC Testnet parity proof (`RFQ #2` filled $12,200 = `2,067,295 gas`, `78 logs` vs `RFQ #3` missed $580 = `2,067,295 gas`, `78 logs`).
  2. Ask one concrete engineering question: *"Our single-tx blind midpoint + ERC-7984 settlement sits at 4.42M depth HCU (88.4% of the 5M depth cap). Do you expect the BSC mainnet depth cap in Q1 2027 to stay at 5M, or should we split quote-pull and base-release across a two-step settlement for extra margin?"*

## Required 4 HackQuest Links (ALL SUBMITTED 16 Dec 2026)

1. **Project codebase (public GitHub repo):** `https://github.com/cyberhooman/quietdesk`
2. **App website (live on BSC Testnet):** `https://quietdesk-bnb.vercel.app`
3. **Demo video (3-minute pitch, YouTube Public):** `https://youtu.be/4TIT3FMSsSI` (`2:53.5` / `173.54s`, `67.9 MB`, `1920x1080` 60fps with motion blur, custom cover thumbnail `docs/shots/cover.png`, verified `HARD SWAPS: none` on `swapcheck.py` and `PASS` on `winners/subcheck.py` against `180s`)
4. **X (Twitter) thread introducing QuietDesk:** `https://x.com/alphalabs_live/status/2133232349509017600` (4-post thread with `cover.png` and `hero.png`)
5. **HackQuest Project Page:** `https://www.hackquest.io/projects/QuietDesk` (`80 — Meets Entry Standard`, submitted to `Zama — Confidential Onchain Finance`, editable until **16 Jan 2027 06:59 WIB**; connect a BSC mainnet wallet before judging to receive cUSDT if selected)
6. **Zama Developer Workshop (Luma):** Registered (`You're In`, Tue 22 Dec 2026, 17:00 WIB) — verify your registration email on Luma so the join link arrives.

## Verified Live BSC Testnet Contracts & Transactions (Chain ID 97)

- **QuietDesk Core:** `0xeA10ce3664546Cc95EbDAf885056A42B33F08Eeb`
- **QuietDesk cWBNB (ERC-7984):** `0x36A33a7F54f13D318Aa9BC04c3f222CF4fA6163E`
- **QuietDesk WBNBMock:** `0xD3068228E548E0234c7654971233d95fda0C4c0b`
- **Zama cUSDCMock (Official):** `0xbD875FBC6048461f703691793049Da082CeF9e78`
- **Zama USDCMock (Official):** `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`
- **Quote #1 (50 cWBNB, $600 hidden floor):** `0x14d8503949f67be5eb276e03a0b846abd0a667e62ee42105ef2ef009a3f24737`
- **RFQ #2 (Crossing HIT, $12,200 cUSDC at $610 midpoint):** `0x77923c3a7d8fa20cbed07e7039b6fb74f8339f85e4fae31941f85eb5b592ca0b` (`2,067,295 gas`, `78 logs`)
- **RFQ #3 (Warm MISS, $580 bid below floor):** `0xa83871585921d9eda149bd094d1b961fb4b4fc7c125a6b0cc2af9f3894cb8a5f` (`2,067,295 gas`, `78 logs`)
- **Selective Audit Grant (RFQ #2):** `0x1c3629fad331739315c85474df8180200cca53fb3afab4d3f525031deef2038a` (`177,685 gas`)

## Short Tagline (Full Sentence)

Match and atomically settle OTC block trades on BNB Chain at the hidden midpoint in Zama cUSDC so a missed bid looks identical to a filled trade on BscScan.

## X (Twitter) Thread Draft (Human Voice)

**Post 1 (attach `docs/shots/cover.png`):**
Selling a 50 BNB block on chain today gives you two bad options. Drop it on a public DEX and MEV bots sandwich it. Quote your floor in a Telegram OTC chat and the buyer fishes your price and walks.

I built QuietDesk on @BNBCHAIN testnet with @zama FHE so two strangers can clear an OTC trade at their hidden midpoint in 1 tx.

Live app: https://quietdesk-bnb.vercel.app

**Post 2:**
ZK lets one person prove a fact about their own secret. Matching an OTC trade needs a contract to compute over two strangers' encrypted limits at the same time.

With Zama FHEVM and ERC-7984 cUSDC, QuietDesk checks bounds, computes the midpoint with a 1-bit shift, checks taker solvency, and swaps real tokens in one BSC transaction.

**Post 3 (attach `docs/shots/hero.png`):**
The best part is what BscScan sees on live BSC Testnet.

Filled $12,200 trade (RFQ #2): 2,067,295 gas, 78 logs, 0 bytes event data.
Missed $580 bid (RFQ #3): 2,067,295 gas, 78 logs, 0 bytes event data.

Zero gas difference on chain. Counterparties cannot fish your floor, and MEV bots see nothing.

**Post 4:**
Only the maker and taker can sign a scoped EIP-712 permit to decrypt their receipt through Zama KMS (12.8s on live testnet).

Need proof for tax or compliance? Either party calls grantAuditAccess for one trade ID. The auditor sees the $610 fill, while the maker's $600 floor stays locked.

Code, 9 Foundry tests, 128 fuzz runs, and live proof: https://github.com/cyberhooman/quietdesk

Built for the BNB Privacy Hackathon (@HackQuest_).
