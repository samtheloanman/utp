// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {UTPGenesisToken} from "../tokens/UTPGenesisToken.sol";

/// @title TokenBound
/// @notice A genesis bucket. The token mints into the buckets in its constructor, so the
/// buckets deploy first and the deployer binds the token exactly once (spec 2026-12-06, 3.4).
/// @dev Also holds the timelock, which controls every bucket.
abstract contract TokenBound {
    address public immutable timelock;
    address private immutable _deployer;
    UTPGenesisToken public token;

    event TokenSet(address indexed token);

    error NotTimelock();
    error NotDeployer();
    error TokenAlreadySet();
    error ZeroAddress();

    constructor(address timelock_) {
        if (timelock_ == address(0)) revert ZeroAddress();
        timelock = timelock_;
        _deployer = msg.sender;
    }

    modifier onlyTimelock() {
        if (msg.sender != timelock) revert NotTimelock();
        _;
    }

    function setToken(address token_) external {
        if (msg.sender != _deployer) revert NotDeployer();
        if (address(token) != address(0)) revert TokenAlreadySet();
        if (token_ == address(0)) revert ZeroAddress();
        token = UTPGenesisToken(token_);
        emit TokenSet(token_);
    }
}
