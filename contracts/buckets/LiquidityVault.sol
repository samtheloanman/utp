// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {TokenBound} from "./TokenBound.sol";

/// @title LiquidityVault
/// @notice Holds the liquidity and partners bucket (DAO relaunch spec 2026-12-06, section 3.4).
/// @dev Deliberately not an allowed sender: `release` reverts in the token until the DAO has
/// unlocked transfers, which follows legal review.
contract LiquidityVault is TokenBound {
    event Released(address indexed to, uint256 amount);

    constructor(address timelock_) TokenBound(timelock_) {}

    function release(address to, uint256 amount) external onlyTimelock {
        emit Released(to, amount);
        SafeERC20.safeTransfer(token, to, amount);
    }
}
