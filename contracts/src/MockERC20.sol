// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title MockERC20
/// @notice Testnet ERC-20 with bounded open minting so anyone can test QuietDesk without permissioned faucets.
contract MockERC20 is ERC20 {
    uint8 private immutable _decimals;
    uint256 public immutable maxMintPerCall;

    error MintExceedsCap(uint256 requested, uint256 maxAllowed);

    constructor(
        string memory name_,
        string memory symbol_,
        uint8 decimals_,
        uint256 maxMintPerCall_
    ) ERC20(name_, symbol_) {
        _decimals = decimals_;
        maxMintPerCall = maxMintPerCall_;
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    function mint(address to, uint256 amount) external {
        if (amount > maxMintPerCall) revert MintExceedsCap(amount, maxMintPerCall);
        _mint(to, amount);
    }
}
