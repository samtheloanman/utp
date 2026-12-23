// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import {IHumanPassView} from "../plugins/ProposerGate.sol";
import {TokenBound} from "./TokenBound.sol";

/// @title RewardsDistributor
/// @notice Holds the community rewards bucket and pays it out in Merkle epochs to HumanPass
/// holders (DAO relaunch spec 2026-12-06, section 3.5). A root opens 48 hours after posting;
/// the guardian or timelock can cancel it before then. `earned` is the DAO's reputation
/// source: lifetime UTP claimed per pass, which cannot be bought or transferred.
/// @dev Leaf = keccak256(keccak256(abi.encode(epoch, passId, amount))), sorted-pair tree.
contract RewardsDistributor is TokenBound {
    uint256 public constant YEARLY_CAP = 60_000_000 ether;
    uint256 public constant YEAR = 365 days;
    uint256 public constant CLAIM_DELAY = 48 hours;

    struct Epoch {
        bytes32 root;
        uint64 claimableAt;
        bool cancelled;
    }

    address public immutable guardian;
    IHumanPassView public immutable pass;
    uint256 public immutable startTime; // year windows are counted from here

    address public poster;
    uint256 public maxPerClaim;
    uint256 public epochCount; // epoch ids start at 1
    mapping(uint256 => Epoch) public epochs;
    mapping(uint256 => mapping(uint256 => bool)) public claimed; // epoch => passId
    mapping(uint256 => uint256) public claimedInYear; // year index => total
    mapping(uint256 => uint256) public earned; // passId => lifetime claimed

    event RootPosted(uint256 indexed epoch, bytes32 root, uint256 claimableAt, string inputsURI);
    event EpochCancelled(uint256 indexed epoch);
    event Claimed(uint256 indexed epoch, uint256 indexed passId, address indexed to, uint256 amount);
    event PosterSet(address indexed poster);
    event MaxPerClaimSet(uint256 maxPerClaim);

    error NotPoster();
    error NotGuardianOrTimelock();
    error EmptyRoot();
    error UnknownEpoch();
    error NotClaimableYet();
    error AlreadyClaimable();
    error RootCancelled();
    error NoPass();
    error AlreadyClaimed();
    error ClaimTooLarge();
    error YearlyCapExceeded();
    error BadProof();

    constructor(address timelock_, address guardian_, address poster_, address pass_, uint256 maxPerClaim_)
        TokenBound(timelock_)
    {
        if (poster_ == address(0) || pass_ == address(0)) revert ZeroAddress();
        guardian = guardian_;
        poster = poster_;
        pass = IHumanPassView(pass_);
        maxPerClaim = maxPerClaim_;
        startTime = block.timestamp;
    }

    // ---- roots ----

    /// @param inputsURI where the epoch's input list is published.
    function postRoot(bytes32 root, string calldata inputsURI) external returns (uint256 epoch) {
        if (msg.sender != poster && msg.sender != timelock) revert NotPoster();
        if (root == bytes32(0)) revert EmptyRoot();
        epoch = ++epochCount;
        uint64 claimableAt = uint64(block.timestamp + CLAIM_DELAY);
        epochs[epoch] = Epoch(root, claimableAt, false);
        emit RootPosted(epoch, root, claimableAt, inputsURI);
    }

    function cancelRoot(uint256 epoch) external {
        if (msg.sender != guardian && msg.sender != timelock) revert NotGuardianOrTimelock();
        Epoch storage e = epochs[epoch];
        if (e.root == bytes32(0)) revert UnknownEpoch();
        if (block.timestamp >= e.claimableAt) revert AlreadyClaimable();
        e.cancelled = true;
        emit EpochCancelled(epoch);
    }

    // ---- claims ----

    function claim(uint256 epoch, uint256 amount, bytes32[] calldata proof) external {
        uint256 passId = pass.passOfHolder(msg.sender);
        if (passId == 0) revert NoPass();
        _checkClaim(epoch, passId, amount, proof);

        uint256 year = (block.timestamp - startTime) / YEAR;
        if (claimedInYear[year] + amount > YEARLY_CAP) revert YearlyCapExceeded();

        claimed[epoch][passId] = true;
        claimedInYear[year] += amount;
        earned[passId] += amount;
        emit Claimed(epoch, passId, msg.sender, amount);
        SafeERC20.safeTransfer(token, msg.sender, amount);
    }

    function _checkClaim(uint256 epoch, uint256 passId, uint256 amount, bytes32[] calldata proof) private view {
        Epoch storage e = epochs[epoch];
        if (e.root == bytes32(0)) revert UnknownEpoch();
        if (e.cancelled) revert RootCancelled();
        if (block.timestamp < e.claimableAt) revert NotClaimableYet();
        if (claimed[epoch][passId]) revert AlreadyClaimed();
        if (amount > maxPerClaim) revert ClaimTooLarge();
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(epoch, passId, amount))));
        if (!MerkleProof.verifyCalldata(proof, e.root, leaf)) revert BadProof();
    }

    // ---- timelock ----

    function setPoster(address poster_) external onlyTimelock {
        if (poster_ == address(0)) revert ZeroAddress();
        poster = poster_;
        emit PosterSet(poster_);
    }

    function setMaxPerClaim(uint256 maxPerClaim_) external onlyTimelock {
        maxPerClaim = maxPerClaim_;
        emit MaxPerClaimSet(maxPerClaim_);
    }
}
