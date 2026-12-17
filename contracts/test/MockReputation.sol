// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @dev Test stand-in for the RewardsDistributor reputation view.
contract MockReputation {
    mapping(uint256 => uint256) public earned;

    function setEarned(uint256 passId, uint256 amount) external {
        earned[passId] = amount;
    }
}
