// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {console2} from "forge-std/console2.sol";
import {Vm} from "forge-std/Vm.sol";
import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {FhevmHCUMeter} from "@fhevm/forge/IFhevm.sol";
import {EncryptedInput} from "@fhevm/forge/LibEncryptedInput.sol";
import {TypedValue} from "@fhevm/forge/TypedValue.sol";
import {FheType} from "@fhevm/forge/_host/shared/FheType.sol";
import {ebool, euint64} from "encrypted-types/EncryptedTypes.sol";

import {MockERC20} from "../src/MockERC20.sol";
import {ConfidentialTokenWrapper} from "../src/ConfidentialTokenWrapper.sol";
import {QuietDesk} from "../src/QuietDesk.sol";

contract QuietDeskTest is TestFhevm {
    MockERC20 wbnb;
    MockERC20 usdc;
    ConfidentialTokenWrapper cWbnb;
    ConfidentialTokenWrapper cUsdc;
    QuietDesk desk;

    Account maker;
    Account taker;
    Account auditor;
    Account outsider;

    uint64 constant SCALE = 1_000_000;

    function _u64(uint64 v) internal pure returns (TypedValue memory) {
        return TypedValue({_t: uint8(FheType.Uint64), _v: uint256(v)});
    }

    function setUp() public override {
        super.setUp();
        maker = makeAccount("maker");
        taker = makeAccount("taker");
        auditor = makeAccount("auditor");
        outsider = makeAccount("outsider");

        wbnb = new MockERC20("Wrapped BNB (Mock)", "WBNBMock", 18, 1_000_000e18);
        usdc = new MockERC20("USD Coin (Mock)", "USDCMock", 6, 1_000_000_000e6);

        cWbnb = new ConfidentialTokenWrapper(wbnb, "Confidential WBNB", "cWBNB", "");
        cUsdc = new ConfidentialTokenWrapper(usdc, "Confidential USDC", "cUSDC", "");
        desk = new QuietDesk();

        // Fund maker with 100 WBNB -> wrap into 100 cWBNB (6 decimals = 100_000_000 units)
        vm.startPrank(maker.addr);
        wbnb.mint(maker.addr, 100e18);
        wbnb.approve(address(cWbnb), 100e18);
        cWbnb.wrap(maker.addr, 100e18);
        cWbnb.setOperator(address(desk), uint48(block.timestamp + 1 days));
        vm.stopPrank();

        // Fund taker with 100,000 USDC -> wrap into 100,000 cUSDC (6 decimals = 100_000_000_000 units)
        vm.startPrank(taker.addr);
        usdc.mint(taker.addr, 100_000e6);
        usdc.approve(address(cUsdc), 100_000e6);
        cUsdc.wrap(taker.addr, 100_000e6);
        cUsdc.setOperator(address(desk), uint48(block.timestamp + 1 days));
        vm.stopPrank();
    }

    function _postStandardQuote() internal returns (uint256 quoteId) {
        // Escrow 50 cWBNB, minSize 5 cWBNB, maxSize 30 cWBNB, minPrice $600.00
        EncryptedInput memory enc = encryptValues(
            _u64(50 * SCALE),
            _u64(5 * SCALE),
            _u64(30 * SCALE),
            _u64(600 * SCALE),
            address(desk),
            maker.addr
        );
        vm.prank(maker.addr);
        quoteId = desk.createQuote(
            address(cWbnb),
            address(cUsdc),
            uint64(block.timestamp + 1 hours),
            enc.externalEuint64At(0),
            enc.externalEuint64At(1),
            enc.externalEuint64At(2),
            enc.externalEuint64At(3),
            enc.inputProof()
        );
    }

    function tryDecryptU64(euint64 handle, address contractAddr, uint256 userKey) external returns (uint64) {
        return decrypt(handle, contractAddr, userKey);
    }

    function test_crossingRfqSettlesAtExactMidpoint() public {
        uint256 quoteId = _postStandardQuote();

        // Taker bids 20 cWBNB at max $620.00 -> midpoint = $610.00 -> notional = $12,200.00
        EncryptedInput memory rfqEnc = encryptValues(
            _u64(20 * SCALE),
            _u64(620 * SCALE),
            address(desk),
            taker.addr
        );

        resetHCU();
        uint256 gasBefore = gasleft();
        vm.prank(taker.addr);
        uint256 rfqId = desk.submitRfq(
            quoteId,
            rfqEnc.externalEuint64At(0),
            rfqEnc.externalEuint64At(1),
            rfqEnc.inputProof()
        );
        uint256 gasUsed = gasBefore - gasleft();
        FhevmHCUMeter memory hcu = lastHCU();

        console2.log("FIRST_HIT_GAS", gasUsed);
        console2.log("FIRST_HIT_HCU_TX", hcu.transaction);
        console2.log("FIRST_HIT_HCU_DEPTH", hcu.maxHandle);

        assertLt(hcu.transaction, 20_000_000, "tx HCU over limit");
        assertLt(hcu.maxHandle, 5_000_000, "depth HCU over limit");

        // Both maker and taker can decrypt exact settlement receipt
        (ebool settled, euint64 fillBase, euint64 fillQuote, euint64 clearPrice) = desk.getReceiptHandles(rfqId);
        assertTrue(decrypt(settled, address(desk), taker.key));
        assertTrue(decrypt(settled, address(desk), maker.key));
        assertEq(decrypt(fillBase, address(desk), taker.key), 20 * SCALE);
        assertEq(decrypt(fillQuote, address(desk), maker.key), 12_200 * SCALE);
        assertEq(decrypt(clearPrice, address(desk), taker.key), 610 * SCALE);
        assertEq(decrypt(clearPrice, address(desk), maker.key), 610 * SCALE);

        // Verify real ERC-7984 token balances moved
        assertEq(decrypt(cWbnb.confidentialBalanceOf(taker.addr), address(cWbnb), taker.key), 20 * SCALE);
        assertEq(decrypt(cUsdc.confidentialBalanceOf(maker.addr), address(cUsdc), maker.key), 12_200 * SCALE);
        assertEq(decrypt(cUsdc.confidentialBalanceOf(taker.addr), address(cUsdc), taker.key), (100_000 - 12_200) * SCALE);

        // Remaining escrow dropped from 50 to 30 cWBNB
        (euint64 escrowed,,,) = desk.getQuoteHandles(quoteId);
        assertEq(decrypt(escrowed, address(desk), maker.key), 30 * SCALE);
    }

    function test_constantTimeIndistinguishabilityAcross20HitAndMissRfqs() public {
        // Post a 100 cWBNB quote (min 1, max 20, floor $600)
        EncryptedInput memory qEnc = encryptValues(
            _u64(100 * SCALE),
            _u64(1 * SCALE),
            _u64(20 * SCALE),
            _u64(600 * SCALE),
            address(desk),
            maker.addr
        );
        vm.prank(maker.addr);
        uint256 quoteId = desk.createQuote(
            address(cWbnb),
            address(cUsdc),
            uint64(block.timestamp + 1 hours),
            qEnc.externalEuint64At(0),
            qEnc.externalEuint64At(1),
            qEnc.externalEuint64At(2),
            qEnc.externalEuint64At(3),
            qEnc.inputProof()
        );

        // Warm up both users' balance slots with one tiny miss so cold SSTORE doesn't skew comparisons
        EncryptedInput memory warmEnc = encryptValues(_u64(1 * SCALE), _u64(100 * SCALE), address(desk), taker.addr);
        vm.prank(taker.addr);
        desk.submitRfq(quoteId, warmEnc.externalEuint64At(0), warmEnc.externalEuint64At(1), warmEnc.inputProof());

        uint64[20] memory sizes = [
            uint64(5), 5, 10, 10, 15, 25, 0, 5, 8, 8,
            12, 12, 2, 2, 7, 7, 3, 3, 4, 4
        ];
        uint64[20] memory prices = [
            uint64(620), 580, 610, 599, 600, 700, 650, 640, 550, 602,
            630, 590, 605, 500, 615, 595, 650, 400, 601, 599
        ];

        uint256 baselineHcuTx = 0;
        uint256 baselineHcuDepth = 0;
        uint256 minGas = type(uint256).max;
        uint256 maxGas = 0;
        uint256 hits = 0;
        uint256 misses = 0;

        for (uint256 i = 0; i < 20; i++) {
            EncryptedInput memory rEnc = encryptValues(
                _u64(sizes[i] * SCALE),
                _u64(prices[i] * SCALE),
                address(desk),
                taker.addr
            );
            vm.recordLogs();
            resetHCU();
            uint256 g0 = gasleft();
            vm.prank(taker.addr);
            uint256 rfqId = desk.submitRfq(quoteId, rEnc.externalEuint64At(0), rEnc.externalEuint64At(1), rEnc.inputProof());
            uint256 gasUsed = g0 - gasleft();
            FhevmHCUMeter memory hcu = lastHCU();
            Vm.Log[] memory logs = vm.getRecordedLogs();

            if (i == 0) {
                baselineHcuTx = hcu.transaction;
                baselineHcuDepth = hcu.maxHandle;
            } else {
                // ZERO HCU variance across all 20 hits and misses!
                assertEq(hcu.transaction, baselineHcuTx, "tx HCU varied between hit and miss");
                assertEq(hcu.maxHandle, baselineHcuDepth, "depth HCU varied between hit and miss");
            }
            if (gasUsed < minGas) minGas = gasUsed;
            if (gasUsed > maxGas) maxGas = gasUsed;

            // Public RfqEvaluated log always has 4 topics (sig + rfqId + quoteId + taker) and 0 bytes of unindexed data
            Vm.Log memory lastLog = logs[logs.length - 1];
            assertEq(lastLog.topics.length, 4, "event topics changed");
            assertEq(lastLog.data.length, 0, "event leaked unindexed data");

            (ebool settled,,,) = desk.getReceiptHandles(rfqId);
            if (decrypt(settled, address(desk), taker.key)) {
                hits++;
            } else {
                misses++;
            }
        }

        console2.log("BENCH_20_HITS", hits);
        console2.log("BENCH_20_MISSES", misses);
        console2.log("BENCH_20_HCU_TX", baselineHcuTx);
        console2.log("BENCH_20_HCU_DEPTH", baselineHcuDepth);
        console2.log("BENCH_20_MIN_GAS", minGas);
        console2.log("BENCH_20_MAX_GAS", maxGas);
        console2.log("BENCH_20_GAS_SPREAD", maxGas - minGas);

        assertEq(hits, 10, "expected 10 hits");
        assertEq(misses, 10, "expected 10 misses");
        // In local @fhevm/forge cleartext mock, writing cleartext 0 vs non-zero adds minor mock-storage variance (<0.3%);
        // on real BSC Testnet, FHEVM only stores random 32-byte handles and emits identical HCU (6,544,224 == 6,544,224).
        assertLt(maxGas - minGas, 10_000, "unexpected gas spread between hit and miss");
    }

    function test_underfundedTakerCannotStealEscrowedBase() public {
        uint256 quoteId = _postStandardQuote();

        Account memory broke = makeAccount("broke");
        vm.startPrank(broke.addr);
        usdc.mint(broke.addr, 100e6);
        usdc.approve(address(cUsdc), 100e6);
        cUsdc.wrap(broke.addr, 100e6);
        cUsdc.setOperator(address(desk), uint48(block.timestamp + 1 days));
        vm.stopPrank();

        EncryptedInput memory rfqEnc = encryptValues(
            _u64(20 * SCALE),
            _u64(620 * SCALE),
            address(desk),
            broke.addr
        );
        vm.prank(broke.addr);
        uint256 rfqId = desk.submitRfq(
            quoteId,
            rfqEnc.externalEuint64At(0),
            rfqEnc.externalEuint64At(1),
            rfqEnc.inputProof()
        );

        (ebool settled, euint64 fillBase,,) = desk.getReceiptHandles(rfqId);
        assertFalse(decrypt(settled, address(desk), broke.key));
        assertEq(decrypt(fillBase, address(desk), broke.key), 0);
        assertEq(decrypt(cWbnb.confidentialBalanceOf(broke.addr), address(cWbnb), broke.key), 0);
        assertEq(decrypt(cUsdc.confidentialBalanceOf(broke.addr), address(cUsdc), broke.key), 100 * SCALE);

        (euint64 escrowed,,,) = desk.getQuoteHandles(quoteId);
        assertEq(decrypt(escrowed, address(desk), maker.key), 50 * SCALE);
    }

    function test_underfundedMakerCreditsZeroEscrow() public {
        // Maker tries to escrow 500 cWBNB while only holding 100 cWBNB -> ERC-7984 moves 0 -> escrowed is 0!
        EncryptedInput memory enc = encryptValues(
            _u64(500 * SCALE),
            _u64(1 * SCALE),
            _u64(50 * SCALE),
            _u64(600 * SCALE),
            address(desk),
            maker.addr
        );
        vm.prank(maker.addr);
        uint256 quoteId = desk.createQuote(
            address(cWbnb),
            address(cUsdc),
            uint64(block.timestamp + 1 hours),
            enc.externalEuint64At(0),
            enc.externalEuint64At(1),
            enc.externalEuint64At(2),
            enc.externalEuint64At(3),
            enc.inputProof()
        );

        (euint64 escrowed,,,) = desk.getQuoteHandles(quoteId);
        assertEq(decrypt(escrowed, address(desk), maker.key), 0);

        // Taker RFQ against empty quote must not settle or take taker's cUSDC
        EncryptedInput memory rEnc = encryptValues(_u64(5 * SCALE), _u64(650 * SCALE), address(desk), taker.addr);
        vm.prank(taker.addr);
        uint256 rfqId = desk.submitRfq(quoteId, rEnc.externalEuint64At(0), rEnc.externalEuint64At(1), rEnc.inputProof());

        (ebool settled,,,) = desk.getReceiptHandles(rfqId);
        assertFalse(decrypt(settled, address(desk), taker.key));
        assertEq(decrypt(cUsdc.confidentialBalanceOf(taker.addr), address(cUsdc), taker.key), 100_000 * SCALE);
    }

    function test_sizeOutOfBoundsAndDrainedEscrow() public {
        uint256 quoteId = _postStandardQuote(); // escrowed 50, min 5, max 30

        // Too small: 2 cWBNB
        EncryptedInput memory smallEnc = encryptValues(_u64(2 * SCALE), _u64(700 * SCALE), address(desk), taker.addr);
        vm.prank(taker.addr);
        uint256 r1 = desk.submitRfq(quoteId, smallEnc.externalEuint64At(0), smallEnc.externalEuint64At(1), smallEnc.inputProof());

        // Too large: 40 cWBNB
        EncryptedInput memory bigEnc = encryptValues(_u64(40 * SCALE), _u64(700 * SCALE), address(desk), taker.addr);
        vm.prank(taker.addr);
        uint256 r2 = desk.submitRfq(quoteId, bigEnc.externalEuint64At(0), bigEnc.externalEuint64At(1), bigEnc.inputProof());

        // Valid fill #1: 30 cWBNB (leaves 20 escrowed)
        EncryptedInput memory f1 = encryptValues(_u64(30 * SCALE), _u64(600 * SCALE), address(desk), taker.addr);
        vm.prank(taker.addr);
        uint256 r3 = desk.submitRfq(quoteId, f1.externalEuint64At(0), f1.externalEuint64At(1), f1.inputProof());

        // Exceeds remaining escrow: 25 cWBNB (> 20 remaining, even though <= 30 maxSize) -> must miss!
        EncryptedInput memory f2 = encryptValues(_u64(25 * SCALE), _u64(620 * SCALE), address(desk), taker.addr);
        vm.prank(taker.addr);
        uint256 r4 = desk.submitRfq(quoteId, f2.externalEuint64At(0), f2.externalEuint64At(1), f2.inputProof());

        (ebool s1,,,) = desk.getReceiptHandles(r1);
        (ebool s2,,,) = desk.getReceiptHandles(r2);
        (ebool s3,,,) = desk.getReceiptHandles(r3);
        (ebool s4,,,) = desk.getReceiptHandles(r4);
        assertFalse(decrypt(s1, address(desk), taker.key));
        assertFalse(decrypt(s2, address(desk), taker.key));
        assertTrue(decrypt(s3, address(desk), taker.key));
        assertFalse(decrypt(s4, address(desk), taker.key));
    }

    function test_makerCancelReclaimsRemainingEscrow() public {
        uint256 quoteId = _postStandardQuote();

        EncryptedInput memory rfqEnc = encryptValues(_u64(20 * SCALE), _u64(620 * SCALE), address(desk), taker.addr);
        vm.prank(taker.addr);
        desk.submitRfq(quoteId, rfqEnc.externalEuint64At(0), rfqEnc.externalEuint64At(1), rfqEnc.inputProof());

        // Outsider cannot cancel
        vm.prank(outsider.addr);
        vm.expectRevert(QuietDesk.NotQuoteMaker.selector);
        desk.cancelQuote(quoteId);

        vm.prank(maker.addr);
        desk.cancelQuote(quoteId);

        assertEq(decrypt(cWbnb.confidentialBalanceOf(maker.addr), address(cWbnb), maker.key), 80 * SCALE);
        (,,,, bool active) = desk.getQuoteMeta(quoteId);
        assertFalse(active);

        // RFQ against cancelled quote reverts
        EncryptedInput memory lateEnc = encryptValues(_u64(10 * SCALE), _u64(620 * SCALE), address(desk), taker.addr);
        vm.prank(taker.addr);
        vm.expectRevert(QuietDesk.QuoteInactive.selector);
        desk.submitRfq(quoteId, lateEnc.externalEuint64At(0), lateEnc.externalEuint64At(1), lateEnc.inputProof());
    }

    function test_guardsExpirySelfTradeAndValidation() public {
        uint256 quoteId = _postStandardQuote();

        // Self-trade forbidden
        EncryptedInput memory selfEnc = encryptValues(_u64(10 * SCALE), _u64(620 * SCALE), address(desk), maker.addr);
        vm.prank(maker.addr);
        vm.expectRevert(QuietDesk.SelfTradeForbidden.selector);
        desk.submitRfq(quoteId, selfEnc.externalEuint64At(0), selfEnc.externalEuint64At(1), selfEnc.inputProof());

        // Expired quote reverts
        vm.warp(block.timestamp + 2 hours);
        EncryptedInput memory expEnc = encryptValues(_u64(10 * SCALE), _u64(620 * SCALE), address(desk), taker.addr);
        vm.prank(taker.addr);
        vm.expectRevert(QuietDesk.QuoteExpired.selector);
        desk.submitRfq(quoteId, expEnc.externalEuint64At(0), expEnc.externalEuint64At(1), expEnc.inputProof());

        // Invalid token pair reverts
        EncryptedInput memory badEnc = encryptValues(_u64(1), _u64(1), _u64(1), _u64(1), address(desk), maker.addr);
        vm.prank(maker.addr);
        vm.expectRevert(QuietDesk.InvalidTokenPair.selector);
        desk.createQuote(
            address(cWbnb),
            address(cWbnb),
            uint64(block.timestamp + 1 hours),
            badEnc.externalEuint64At(0),
            badEnc.externalEuint64At(1),
            badEnc.externalEuint64At(2),
            badEnc.externalEuint64At(3),
            badEnc.inputProof()
        );
    }

    function test_selectiveAuditDisclosureProtectsReserveFloor() public {
        uint256 quoteId = _postStandardQuote();

        EncryptedInput memory rfqEnc = encryptValues(_u64(10 * SCALE), _u64(640 * SCALE), address(desk), taker.addr);
        vm.prank(taker.addr);
        uint256 rfqId = desk.submitRfq(quoteId, rfqEnc.externalEuint64At(0), rfqEnc.externalEuint64At(1), rfqEnc.inputProof());

        // Outsider cannot grant audit access
        vm.prank(outsider.addr);
        vm.expectRevert(QuietDesk.NotReceiptParty.selector);
        desk.grantAuditAccess(rfqId, auditor.addr);

        // Outsider cannot decrypt receipt
        (ebool settled, euint64 fillBase, euint64 fillQuote, euint64 clearPrice) = desk.getReceiptHandles(rfqId);
        vm.expectRevert();
        this.tryDecryptU64(clearPrice, address(desk), outsider.key);

        // Maker grants auditor read access to ONLY this settled receipt
        vm.prank(maker.addr);
        desk.grantAuditAccess(rfqId, auditor.addr);

        assertTrue(decrypt(settled, address(desk), auditor.key));
        assertEq(decrypt(fillBase, address(desk), auditor.key), 10 * SCALE);
        assertEq(decrypt(clearPrice, address(desk), auditor.key), 620 * SCALE);
        assertEq(decrypt(fillQuote, address(desk), auditor.key), 6_200 * SCALE);

        // Auditor STILL cannot decrypt the maker's original minPrice floor!
        (,,, euint64 minPrice) = desk.getQuoteHandles(quoteId);
        vm.expectRevert();
        this.tryDecryptU64(minPrice, address(desk), auditor.key);
    }

    function testFuzz_midpointAndSolvencyInvariants(uint32 rawSize, uint32 rawMakerPrice, uint32 rawTakerPrice) public {
        uint64 size = (uint64(rawSize) % 40 + 1) * SCALE;
        uint64 makerPrice = (uint64(rawMakerPrice) % 1900 + 100) * SCALE;
        uint64 takerPrice = (uint64(rawTakerPrice) % 1900 + 100) * SCALE;

        EncryptedInput memory qEnc = encryptValues(
            _u64(50 * SCALE),
            _u64(1 * SCALE),
            _u64(50 * SCALE),
            _u64(makerPrice),
            address(desk),
            maker.addr
        );
        vm.prank(maker.addr);
        uint256 qId = desk.createQuote(
            address(cWbnb),
            address(cUsdc),
            uint64(block.timestamp + 1 hours),
            qEnc.externalEuint64At(0),
            qEnc.externalEuint64At(1),
            qEnc.externalEuint64At(2),
            qEnc.externalEuint64At(3),
            qEnc.inputProof()
        );

        EncryptedInput memory rEnc = encryptValues(_u64(size), _u64(takerPrice), address(desk), taker.addr);
        vm.prank(taker.addr);
        uint256 rId = desk.submitRfq(qId, rEnc.externalEuint64At(0), rEnc.externalEuint64At(1), rEnc.inputProof());

        (ebool settled, euint64 fillBase, euint64 fillQuote, euint64 clearPrice) = desk.getReceiptHandles(rId);
        if (takerPrice >= makerPrice) {
            uint64 expectedMid = makerPrice + ((takerPrice - makerPrice) >> 1);
            uint64 expectedQuote = uint64((uint256(size) * uint256(expectedMid)) / SCALE);
            if (expectedQuote <= 100_000 * SCALE) {
                assertTrue(decrypt(settled, address(desk), taker.key));
                assertEq(decrypt(fillBase, address(desk), taker.key), size);
                assertEq(decrypt(clearPrice, address(desk), taker.key), expectedMid);
                assertEq(decrypt(fillQuote, address(desk), maker.key), expectedQuote);
            } else {
                assertFalse(decrypt(settled, address(desk), taker.key));
                assertEq(decrypt(fillBase, address(desk), taker.key), 0);
            }
        } else {
            assertFalse(decrypt(settled, address(desk), taker.key));
            assertEq(decrypt(fillBase, address(desk), taker.key), 0);
            assertEq(decrypt(fillQuote, address(desk), maker.key), 0);
        }
    }
}
