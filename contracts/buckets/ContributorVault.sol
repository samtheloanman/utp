// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ContributorVestingWallet} from "./ContributorVestingWallet.sol";
import {TokenBound} from "./TokenBound.sol";

/// @title ContributorVault
/// @notice Holds the contributor bucket. The timelock turns parts of it into vesting wallets
/// (DAO relaunch spec 2026-12-06, section 3.4). Grants cannot be clawed back.
contract ContributorVault is TokenBound {
    event GrantCreated(address indexed beneficiary, address indexed wallet, uint256 amount);

    constructor(address timelock_) TokenBound(timelock_) {}

    function createGrant(address beneficiary, uint256 amount) external onlyTimelock returns (address wallet) {
        wallet = address(new ContributorVestingWallet(beneficiary, address(token)));
        emit GrantCreated(beneficiary, wallet, amount);
        token.allowVestingWallet(wallet);
        SafeERC20.safeTransfer(token, wallet, amount);
    }
}
