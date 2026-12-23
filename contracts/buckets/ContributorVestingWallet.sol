// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {VestingWallet} from "@openzeppelin/contracts/finance/VestingWallet.sol";
import {VestingWalletCliff} from "@openzeppelin/contracts/finance/VestingWalletCliff.sol";
import {UTPGenesisToken} from "../tokens/UTPGenesisToken.sol";

/// @title ContributorVestingWallet
/// @notice One contributor grant: 1-year cliff, 4-year linear vest, starting at creation.
/// @dev The wallet is an allowed UTP sender, so its owner can only change once transfers are
/// unlocked. Otherwise handing over the wallet would be a transfer of locked UTP.
contract ContributorVestingWallet is VestingWalletCliff {
    uint64 private constant DURATION = 4 * 365 days;
    uint64 private constant CLIFF = 365 days;

    UTPGenesisToken public immutable utp;

    error PositionLocked();

    constructor(address beneficiary, address utp_)
        VestingWallet(beneficiary, uint64(block.timestamp), DURATION)
        VestingWalletCliff(CLIFF)
    {
        utp = UTPGenesisToken(utp_);
    }

    function transferOwnership(address newOwner) public override {
        if (!utp.transfersUnlocked()) revert PositionLocked();
        super.transferOwnership(newOwner);
    }

    /// @dev Never: an ownerless wallet would strand the grant.
    function renounceOwnership() public pure override(Ownable) {
        revert PositionLocked();
    }
}
