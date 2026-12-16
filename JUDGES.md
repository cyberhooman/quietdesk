# For Hackathon Judges (3-Minute Verification Guide)

QuietDesk is a constant-time blind midpoint OTC desk on BNB Smart Chain Testnet powered by Zama FHEVM (`@fhevm/solidity 0.14.9`) and OpenZeppelin ERC-7984 confidential tokens (`cUSDCMock` + `cWBNB`).

## 1. Check the product in 30 seconds (no wallet needed)

1. Open the live app.
2. Read the top before-and-after split panel: **Public Chain View (What BscScan Sees)** vs **Private Counterparty View (EIP-712 Permit)**.
3. Click the **Interactive FHE Circuit (No Wallet)** tab and click the 4 presets:
   - **Crossing Hit (Midpoint Fill)**: Maker floor `$600`, Taker max bid `$620` -> clears at `$610` midpoint (`20 cWBNB` for `$12,200 cUSDC`).
   - **Price Miss (Fishing Attempt)**: Taker bids `$595` -> moves `0`, emits identical `RfqEvaluated` event (`0 bytes` unindexed data) and executes identical `6,544,224` HCU.
   - **Underfunded Taker Grief**: Taker bids `$620` with only `$100 cUSDC` -> ERC-7984 transfers `0`, solvency check `FHE.gt(paidQuote, 0)` catches it and leaves all `50 cWBNB` maker escrow intact.

## 2. Verify the FHE circuit and HCU parity locally (60 seconds)

Requires Foundry (`forge`). No RPC key, no node, and no test funds needed.

```bash
cd contracts
npm install --legacy-peer-deps
forge test -vv
```

What this proves in under 3 seconds:
- **9 of 9 unit and invariant tests pass**, plus **128 of 128 fuzz runs** checking midpoint math and solvency bounds.
- **`test_constantTimeIndistinguishabilityAcross20HitAndMissRfqs`**: runs 10 crossing hits and 10 misses in sequence and asserts **exact 0 HCU variance** (`6,544,224` tx HCU and `4,419,000` depth HCU on all 20 runs) plus `0 bytes` unindexed log data.
- **`test_underfundedTakerCannotStealEscrowedBase`**: proves an underfunded taker gets `0 cWBNB` and cannot drain escrowed inventory.
- **`test_selectiveAuditDisclosureProtectsReserveFloor`**: proves an outsider reverts on decrypt, an authorized auditor can read the settled trade receipt, and the auditor still reverts when attempting to read the maker's original reserve floor.

## 3. Try live BSC Testnet FHEVM end-to-end (2 minutes, MetaMask on Chain ID 97)

1. Open the **Live BSC Testnet Desk** tab and connect a wallet on BSC Testnet (Chain ID `97`).
2. Click **Mint & Shield 50k** to mint Zama's official `USDCMock` (`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`) and wrap it into Zama's official `cUSDCMock` (`0xbD875FBC6048461f703691793049Da082CeF9e78`).
3. Click **Mint & Shield 50** to mint `WBNBMock` and wrap it into `cWBNB`.
4. Click **Approve Desk** on both tokens to grant operator access, then **Sign Permit & Decrypt** to authorize scoped EIP-712 user decryption.
5. Post a blind quote from one account, submit a blind RFQ from a second account, inspect both BscScan links, and decrypt the private receipt.

## Where to inspect the core code

- Core constant-time FHE matcher & ERC-7984 settlement: `contracts/src/QuietDesk.sol`
  - Overflow-free midpoint & balanced HCU tree: `_evaluateMatch`
  - Single-tx solvency gate & constant-time transfer: `submitRfq` and `_settleRfq`
  - Selective compliance reveal: `grantAuditAccess`
- ERC-7984 confidential wrapper (`ZamaMultiChainConfig`): `contracts/src/ConfidentialTokenWrapper.sol`
- HCU metering, constant-time audit, security & fuzz tests: `contracts/test/QuietDesk.t.sol`
- Zama SDK v3.9.2 (`bscTestnet`) client & scoped EIP-712 permits: `app/src/config.ts` and `app/src/components/LiveDesk.tsx`
- Live BSC Testnet verification & latency script: `app/scripts/verify-testnet.mjs`
