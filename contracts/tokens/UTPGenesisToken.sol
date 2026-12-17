// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title UTPGenesisToken
/// @notice "Uniting The People" (UTP) reputation and rewards token for the DAO relaunch
/// (spec 2026-12-06, step A). Fixed supply: the constructor mints 1B into four bucket
/// contracts and no mint function exists. UTP carries no voting power (votes come from
/// HumanPass). Transfers are off at launch except from allow-listed senders; the timelock
/// can unlock transfers once and can never re-lock them.
contract UTPGenesisToken is ERC20 {
    uint256 public constant TOTAL_SUPPLY = 1_000_000_000 ether;
    uint256 public constant REWARDS_BUCKET = 600_000_000 ether;
    uint256 public constant TREASURY_BUCKET = 250_000_000 ether;
    uint256 public constant CONTRIBUTOR_BUCKET = 100_000_000 ether;
    uint256 public constant LIQUIDITY_BUCKET = 50_000_000 ether;

    address public immutable timelock;
    address public immutable rewardsDistributor;
    address public immutable treasury;
    address public immutable contributorVault;
    address public immutable liquidityVault;

    bool public transfersUnlocked;
    mapping(address => bool) public isVestingWallet;

    event TransfersUnlocked();
    event VestingWalletAllowed(address indexed wallet);

    error TransfersLocked();
    error NotTimelock();
    error NotContributorVault();
    error AlreadyUnlocked();
    error ZeroAddress();

    constructor(
        address timelock_,
        address rewardsDistributor_,
        address treasury_,
        address contributorVault_,
        address liquidityVault_
    ) ERC20("Uniting The People", "UTP") {
        if (
            timelock_ == address(0) || rewardsDistributor_ == address(0) || treasury_ == address(0)
                || contributorVault_ == address(0) || liquidityVault_ == address(0)
        ) revert ZeroAddress();
        timelock = timelock_;
        rewardsDistributor = rewardsDistributor_;
        treasury = treasury_;
        contributorVault = contributorVault_;
        liquidityVault = liquidityVault_;
        _mint(rewardsDistributor_, REWARDS_BUCKET);
        _mint(treasury_, TREASURY_BUCKET);
        _mint(contributorVault_, CONTRIBUTOR_BUCKET);
        _mint(liquidityVault_, LIQUIDITY_BUCKET);
    }

    /// @notice One-way switch. After this, every holder may transfer.
    function unlockTransfers() external {
        if (msg.sender != timelock) revert NotTimelock();
        if (transfersUnlocked) revert AlreadyUnlocked();
        transfersUnlocked = true;
        emit TransfersUnlocked();
    }

    /// @notice The contributor vault registers each vesting wallet it creates as an allowed sender.
    function allowVestingWallet(address wallet) external {
        if (msg.sender != contributorVault) revert NotContributorVault();
        if (wallet == address(0)) revert ZeroAddress();
        isVestingWallet[wallet] = true;
        emit VestingWalletAllowed(wallet);
    }

    /// @notice True when `from` may send while transfers are locked.
    function isAllowedSender(address from) public view returns (bool) {
        return from == rewardsDistributor || from == treasury || from == contributorVault || isVestingWallet[from];
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && !transfersUnlocked && !isAllowedSender(from)) revert TransfersLocked();
        super._update(from, to, value);
    }
}
