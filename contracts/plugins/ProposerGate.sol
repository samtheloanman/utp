// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IHumanPassView {
    function passOfHolder(address holder) external view returns (uint256);
}

/// @dev Reputation source: lifetime UTP claimed per pass (RewardsDistributor, relaunch step B).
interface IReputationSource {
    function earned(uint256 passId) external view returns (uint256);
}

/// @title ProposerGate
/// @notice Who may open a binding proposal (DAO relaunch spec 2026-12-06, section 3.3):
/// a HumanPass holder who is either a steward whose term has not expired, or has earned at
/// least `minReputation`. Initial stewards are named at deploy with one shared expiry, so
/// somebody can propose before rewards start. All later changes are timelock-only.
contract ProposerGate {
    address public immutable timelock;
    IHumanPassView public immutable pass;

    IReputationSource public reputation; // zero until the rewards distributor exists
    uint256 public minReputation;
    mapping(address => uint64) public stewardUntil; // unix time; 0 = not a steward

    event StewardSet(address indexed account, uint64 until);
    event ReputationSourceSet(address indexed source);
    event MinReputationSet(uint256 minReputation);

    error NotTimelock();
    error ZeroAddress();

    constructor(
        address timelock_,
        address pass_,
        uint256 minReputation_,
        address[] memory stewards,
        uint64 stewardExpiry
    ) {
        if (timelock_ == address(0) || pass_ == address(0)) revert ZeroAddress();
        timelock = timelock_;
        pass = IHumanPassView(pass_);
        minReputation = minReputation_;
        for (uint256 i = 0; i < stewards.length; i++) {
            stewardUntil[stewards[i]] = stewardExpiry;
            emit StewardSet(stewards[i], stewardExpiry);
        }
    }

    modifier onlyTimelock() {
        if (msg.sender != timelock) revert NotTimelock();
        _;
    }

    function canPropose(address account) external view returns (bool) {
        uint256 passId = pass.passOfHolder(account);
        if (passId == 0) return false;
        if (stewardUntil[account] > block.timestamp) return true;
        return address(reputation) != address(0) && reputation.earned(passId) >= minReputation;
    }

    /// @notice Sets or ends (until = 0) a steward term.
    function setSteward(address account, uint64 until) external onlyTimelock {
        stewardUntil[account] = until;
        emit StewardSet(account, until);
    }

    function setReputationSource(address source) external onlyTimelock {
        reputation = IReputationSource(source);
        emit ReputationSourceSet(source);
    }

    function setMinReputation(uint256 minReputation_) external onlyTimelock {
        minReputation = minReputation_;
        emit MinReputationSet(minReputation_);
    }
}
