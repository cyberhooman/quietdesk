// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title QuietDesk
/// @notice Constant-time blind midpoint OTC RFQ desk on Zama FHEVM and ERC-7984 confidential tokens.
/// @dev Makers escrow real ERC-7984 base inventory under encrypted bounds (minSize, maxSize, minPrice).
///      Takers submit encrypted RFQs (size, maxPrice) funded in ERC-7984 quote tokens (such as Zama cUSDCMock).
///      In one atomic transaction, FHE checks crossing, bounds, escrow availability, and taker solvency,
///      clears at the overflow-free midpoint, and executes unconditional constant-time ERC-7984 transfers.
///      Hit and miss emit identical public events and run identical FHE/token transfer paths.
contract QuietDesk is ZamaMultiChainConfig, ReentrancyGuard {
    /// @notice Fixed-point price denominator (6 decimals: 1_000_000 = 1.000000 quote per base).
    uint64 public constant PRICE_SCALE = 1_000_000;

    /// @notice Upper bound on encrypted size and price inputs (1_000_000 tokens / $1_000_000 per token).
    /// @dev Guarantees takerSize * clearPrice / PRICE_SCALE <= 1e18 < type(uint64).max (1.84e19), eliminating mulDiv wrap.
    uint64 public constant MAX_ENCRYPTED_VALUE = 1_000_000_000_000;

    struct Quote {
        address maker;
        address baseToken;
        address quoteToken;
        uint64 expiry;
        bool active;
        euint64 escrowed;
        euint64 minSize;
        euint64 maxSize;
        euint64 minPrice;
    }

    struct RfqReceipt {
        uint256 quoteId;
        address maker;
        address taker;
        uint64 timestamp;
        ebool settled;
        euint64 fillBase;
        euint64 fillQuote;
        euint64 clearPrice;
    }

    uint256 public nextQuoteId = 1;
    uint256 public nextRfqId = 1;

    mapping(uint256 => Quote) private _quotes;
    mapping(uint256 => RfqReceipt) private _receipts;

    /// @notice Emitted when a maker posts a new blind OTC quote. Carries zero price/size metadata.
    event QuoteCreated(
        uint256 indexed quoteId,
        address indexed maker,
        address indexed baseToken,
        address quoteToken,
        uint64 expiry
    );

    /// @notice Emitted when a maker cancels a quote and reclaims remaining encrypted base inventory.
    event QuoteCancelled(uint256 indexed quoteId, address indexed maker);

    /// @notice Emitted on every RFQ attempt, hit or miss. Deliberately omits match flag, size, and price.
    event RfqEvaluated(uint256 indexed rfqId, uint256 indexed quoteId, address indexed taker);

    /// @notice Emitted when maker or taker grants an auditor read access to one settled RFQ receipt.
    event AuditAccessGranted(uint256 indexed rfqId, address indexed grantor, address indexed auditor);

    error InvalidTokenPair();
    error InvalidExpiry();
    error QuoteNotFound();
    error QuoteInactive();
    error QuoteExpired();
    error NotQuoteMaker();
    error SelfTradeForbidden();
    error ReceiptNotFound();
    error NotReceiptParty();
    error InvalidAuditor();

    /// @notice Create a new blind OTC quote by escrowing real ERC-7984 base tokens into QuietDesk.
    /// @dev Maker must call `baseToken.setOperator(address(desk), until)` first.
    ///      Credits only the actual handle returned by `confidentialTransferFrom`, never the requested amount.
    function createQuote(
        address baseToken,
        address quoteToken,
        uint64 expiry,
        externalEuint64 encDeposit,
        externalEuint64 encMinSize,
        externalEuint64 encMaxSize,
        externalEuint64 encMinPrice,
        bytes calldata inputProof
    ) external nonReentrant returns (uint256 quoteId) {
        if (baseToken == address(0) || quoteToken == address(0) || baseToken == quoteToken) {
            revert InvalidTokenPair();
        }
        if (expiry <= block.timestamp) {
            revert InvalidExpiry();
        }

        quoteId = nextQuoteId++;
        Quote storage q = _quotes[quoteId];
        q.maker = msg.sender;
        q.baseToken = baseToken;
        q.quoteToken = quoteToken;
        q.expiry = expiry;
        q.active = true;

        // Pull real ERC-7984 base tokens exclusively from msg.sender and credit only what actually moved.
        {
            euint64 depositReq = FHE.fromExternal(encDeposit, inputProof);
            FHE.allowTransient(depositReq, baseToken);
            euint64 escrowed = IERC7984(baseToken).confidentialTransferFrom(msg.sender, address(this), depositReq);
            q.escrowed = escrowed;
            FHE.allowThis(escrowed);
            FHE.allow(escrowed, msg.sender);
        }

        _storeQuoteBounds(q, encMinSize, encMaxSize, encMinPrice, inputProof);

        emit QuoteCreated(quoteId, msg.sender, baseToken, quoteToken, expiry);
    }

    function _storeQuoteBounds(
        Quote storage q,
        externalEuint64 encMinSize,
        externalEuint64 encMaxSize,
        externalEuint64 encMinPrice,
        bytes calldata inputProof
    ) internal {
        euint64 maxCap = FHE.asEuint64(MAX_ENCRYPTED_VALUE);
        euint64 boundedMinSize = FHE.min(FHE.fromExternal(encMinSize, inputProof), maxCap);
        euint64 boundedMaxSize = FHE.min(FHE.fromExternal(encMaxSize, inputProof), maxCap);
        euint64 boundedMinPrice = FHE.min(FHE.fromExternal(encMinPrice, inputProof), maxCap);

        q.minSize = boundedMinSize;
        q.maxSize = boundedMaxSize;
        q.minPrice = boundedMinPrice;

        FHE.allowThis(boundedMinSize);
        FHE.allow(boundedMinSize, msg.sender);
        FHE.allowThis(boundedMaxSize);
        FHE.allow(boundedMaxSize, msg.sender);
        FHE.allowThis(boundedMinPrice);
        FHE.allow(boundedMinPrice, msg.sender);
    }

    /// @notice Submit a blind RFQ against an active quote. Evaluates crossing, midpoint, and settlement in one tx.
    /// @dev Taker must call `quoteToken.setOperator(address(desk), until)` first.
    ///      On a miss (price below floor, size out of bounds, insufficient escrow, or underfunded taker),
    ///      both ERC-7984 transfers execute with encrypted zero so public chain traces match a filled trade.
    function submitRfq(
        uint256 quoteId,
        externalEuint64 encSize,
        externalEuint64 encMaxPrice,
        bytes calldata inputProof
    ) external nonReentrant returns (uint256 rfqId) {
        Quote storage q = _quotes[quoteId];
        if (q.maker == address(0)) revert QuoteNotFound();
        if (!q.active) revert QuoteInactive();
        if (block.timestamp > q.expiry) revert QuoteExpired();
        if (msg.sender == q.maker) revert SelfTradeForbidden();

        euint64 takerSize = FHE.fromExternal(encSize, inputProof);
        euint64 takerMaxPrice = FHE.fromExternal(encMaxPrice, inputProof);

        (ebool crosses, euint64 clearPrice, euint64 requiredQuote) = _evaluateMatch(q, takerSize, takerMaxPrice);

        // Pull quote payment directly from msg.sender (taker) to maker.
        // On a miss, targetQuote is encrypted 0. On an underfunded taker, ERC-7984 moves encrypted 0.
        euint64 targetQuote = FHE.select(crosses, requiredQuote, FHE.asEuint64(0));
        FHE.allowTransient(targetQuote, q.quoteToken);
        euint64 paidQuote = IERC7984(q.quoteToken).confidentialTransferFrom(msg.sender, q.maker, targetQuote);

        // ERC-7984 returns either targetQuote (> 0 iff crosses && funded) or 0.
        // Checking paidQuote > 0 confirms both crossing and taker solvency in one plaintext comparison.
        ebool settled = FHE.gt(paidQuote, 0);
        rfqId = _settleRfq(quoteId, q, takerSize, paidQuote, clearPrice, settled);
        emit RfqEvaluated(rfqId, quoteId, msg.sender);
    }

    function _settleRfq(
        uint256 quoteId,
        Quote storage q,
        euint64 takerSize,
        euint64 paidQuote,
        euint64 clearPrice,
        ebool settled
    ) internal returns (uint256 rfqId) {
        euint64 fillBase = FHE.select(settled, takerSize, FHE.asEuint64(0));
        euint64 fillQuote = FHE.select(settled, paidQuote, FHE.asEuint64(0));
        euint64 settledPrice = FHE.select(settled, clearPrice, FHE.asEuint64(0));

        // Update escrowed balance before outbound transfer (CEI).
        euint64 remainingEscrow = FHE.sub(q.escrowed, fillBase);
        q.escrowed = remainingEscrow;
        FHE.allowThis(remainingEscrow);
        FHE.allow(remainingEscrow, q.maker);

        // Store private receipt readable only by maker and taker (plus any explicitly granted auditor).
        rfqId = nextRfqId++;
        RfqReceipt storage r = _receipts[rfqId];
        r.quoteId = quoteId;
        r.maker = q.maker;
        r.taker = msg.sender;
        r.timestamp = uint64(block.timestamp);
        r.settled = settled;
        r.fillBase = fillBase;
        r.fillQuote = fillQuote;
        r.clearPrice = settledPrice;

        _allowReceiptHandles(r, q.maker, msg.sender);

        // Release escrowed base tokens to taker (encrypted 0 on miss or underfunded taker).
        FHE.allowTransient(fillBase, q.baseToken);
        IERC7984(q.baseToken).confidentialTransfer(msg.sender, fillBase);
    }

    /// @notice Cancel an active quote and return any remaining escrowed base tokens to the maker.
    function cancelQuote(uint256 quoteId) external nonReentrant {
        Quote storage q = _quotes[quoteId];
        if (q.maker == address(0)) revert QuoteNotFound();
        if (msg.sender != q.maker) revert NotQuoteMaker();
        if (!q.active) revert QuoteInactive();

        euint64 refund = q.escrowed;
        q.active = false;
        euint64 zero = FHE.asEuint64(0);
        q.escrowed = zero;
        FHE.allowThis(zero);
        FHE.allow(zero, q.maker);

        FHE.allowTransient(refund, q.baseToken);
        IERC7984(q.baseToken).confidentialTransfer(q.maker, refund);

        emit QuoteCancelled(quoteId, q.maker);
    }

    /// @notice Selectively disclose one RFQ receipt to an auditor or compliance reviewer via Zama ACL.
    /// @dev Does not reveal the maker's original minPrice/bounds or any other RFQ on the desk.
    function grantAuditAccess(uint256 rfqId, address auditor) external {
        RfqReceipt storage r = _receipts[rfqId];
        if (r.maker == address(0)) revert ReceiptNotFound();
        if (msg.sender != r.maker && msg.sender != r.taker) revert NotReceiptParty();
        if (auditor == address(0)) revert InvalidAuditor();

        FHE.allow(r.settled, auditor);
        FHE.allow(r.fillBase, auditor);
        FHE.allow(r.fillQuote, auditor);
        FHE.allow(r.clearPrice, auditor);

        emit AuditAccessGranted(rfqId, msg.sender, auditor);
    }

    /// @notice Public metadata for a quote (never reveals reserve price, size limits, or inventory).
    function getQuoteMeta(uint256 quoteId)
        external
        view
        returns (address maker, address baseToken, address quoteToken, uint64 expiry, bool active)
    {
        Quote storage q = _quotes[quoteId];
        if (q.maker == address(0)) revert QuoteNotFound();
        return (q.maker, q.baseToken, q.quoteToken, q.expiry, q.active);
    }

    /// @notice Encrypted quote handles (decryptable only by maker via ACL).
    function getQuoteHandles(uint256 quoteId)
        external
        view
        returns (euint64 escrowed, euint64 minSize, euint64 maxSize, euint64 minPrice)
    {
        Quote storage q = _quotes[quoteId];
        if (q.maker == address(0)) revert QuoteNotFound();
        return (q.escrowed, q.minSize, q.maxSize, q.minPrice);
    }

    /// @notice Public metadata for an RFQ receipt.
    function getReceiptMeta(uint256 rfqId)
        external
        view
        returns (uint256 quoteId, address maker, address taker, uint64 timestamp)
    {
        RfqReceipt storage r = _receipts[rfqId];
        if (r.maker == address(0)) revert ReceiptNotFound();
        return (r.quoteId, r.maker, r.taker, r.timestamp);
    }

    /// @notice Encrypted handles for an RFQ receipt (decryptable only by maker, taker, or granted auditor).
    function getReceiptHandles(uint256 rfqId)
        external
        view
        returns (ebool settled, euint64 fillBase, euint64 fillQuote, euint64 clearPrice)
    {
        RfqReceipt storage r = _receipts[rfqId];
        if (r.maker == address(0)) revert ReceiptNotFound();
        return (r.settled, r.fillBase, r.fillQuote, r.clearPrice);
    }

    /// @dev Balanced-tree FHE evaluation keeping critical HCU depth short.
    function _evaluateMatch(
        Quote storage q,
        euint64 takerSize,
        euint64 takerMaxPrice
    ) internal returns (ebool crosses, euint64 clearPrice, euint64 requiredQuote) {
        // Clamp taker inputs upfront in parallel so clearPrice and mulDiv cannot overflow even on hostile inputs.
        euint64 safeSize = FHE.min(takerSize, MAX_ENCRYPTED_VALUE);
        euint64 safeMaxPrice = FHE.min(takerMaxPrice, MAX_ENCRYPTED_VALUE);

        ebool priceOk = FHE.ge(safeMaxPrice, q.minPrice);
        ebool eligible;
        {
            ebool sizeOk = FHE.and(FHE.ge(takerSize, q.minSize), FHE.le(takerSize, q.maxSize));
            ebool escrowAndPos = FHE.and(FHE.le(takerSize, q.escrowed), FHE.gt(takerSize, 0));
            ebool boundsOk = FHE.and(
                FHE.le(takerSize, MAX_ENCRYPTED_VALUE),
                FHE.le(takerMaxPrice, MAX_ENCRYPTED_VALUE)
            );
            eligible = FHE.and(FHE.and(priceOk, sizeOk), FHE.and(escrowAndPos, boundsOk));
        }

        // Overflow-free midpoint: minPrice + ((safeMaxPrice - minPrice) >> 1) when priceOk, else minPrice.
        // Both q.minPrice and safeMaxPrice are <= MAX_ENCRYPTED_VALUE, so clearPrice <= MAX_ENCRYPTED_VALUE.
        euint64 safeSpread = FHE.select(priceOk, FHE.sub(safeMaxPrice, q.minPrice), FHE.asEuint64(0));
        clearPrice = FHE.add(q.minPrice, FHE.shr(safeSpread, 1));
        requiredQuote = FHE.mulDiv(safeSize, clearPrice, PRICE_SCALE);

        crosses = FHE.and(eligible, FHE.gt(requiredQuote, 0));
    }

    function _allowReceiptHandles(RfqReceipt storage r, address maker, address taker) internal {
        FHE.allowThis(r.settled);
        FHE.allow(r.settled, maker);
        FHE.allow(r.settled, taker);

        FHE.allowThis(r.fillBase);
        FHE.allow(r.fillBase, maker);
        FHE.allow(r.fillBase, taker);

        FHE.allowThis(r.fillQuote);
        FHE.allow(r.fillQuote, maker);
        FHE.allow(r.fillQuote, taker);

        FHE.allowThis(r.clearPrice);
        FHE.allow(r.clearPrice, maker);
        FHE.allow(r.clearPrice, taker);
    }
}
