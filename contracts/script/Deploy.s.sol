// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Script, console2} from "forge-std/Script.sol";
import {MockERC20} from "../src/MockERC20.sol";
import {ConfidentialTokenWrapper} from "../src/ConfidentialTokenWrapper.sol";
import {QuietDesk} from "../src/QuietDesk.sol";

/// @notice Deploys WBNBMock, ConfidentialWBNB (ERC-7984), and QuietDesk on BSC Testnet (Chain ID 97).
///         Pairs directly with Zama's official BNB_CONFIDENTIAL_USDC_MOCK (cUSDCMock).
contract DeployQuietDesk is Script {
    // Official Zama Protocol Registry addresses on BSC Testnet (Chain ID 97)
    address constant ZAMA_USDC_MOCK = 0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC;
    address constant ZAMA_CUSDC_MOCK = 0xbD875FBC6048461f703691793049Da082CeF9e78;

    function run() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        vm.startBroadcast(deployerKey);

        MockERC20 wbnbMock = new MockERC20("Wrapped BNB (QuietDesk Test)", "WBNBMock", 18, 10_000e18);
        ConfidentialTokenWrapper cWbnb = new ConfidentialTokenWrapper(
            wbnbMock,
            "Confidential WBNB",
            "cWBNB",
            ""
        );
        QuietDesk desk = new QuietDesk();

        vm.stopBroadcast();

        console2.log("=== QuietDesk Deployment (Chain ID:", block.chainid, ") ===");
        console2.log("WBNBMock:    ", address(wbnbMock));
        console2.log("cWBNB:       ", address(cWbnb));
        console2.log("USDCMock:    ", ZAMA_USDC_MOCK);
        console2.log("cUSDCMock:   ", ZAMA_CUSDC_MOCK);
        console2.log("QuietDesk:   ", address(desk));
    }
}
