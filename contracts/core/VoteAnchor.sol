// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";

/// @title VoteAnchor
/// @notice Append-only on-chain anchor for off-chain UTP ballot hash chains, tallies, and bill content.
contract VoteAnchor is Ownable {
    struct Anchor {
        bytes32 billContentHash;
        bytes32 headHash;
        bytes32 tallyHash;
        bytes32 merkleRoot;
        uint64 voteCount;
        uint64 anchoredAt;
    }

    mapping(bytes32 => mapping(uint32 => Anchor)) private _anchors;
    mapping(bytes32 => uint32) public latestEpoch;

    error InvalidBallotId();
    error InvalidEpoch();
    error EpochAlreadyAnchored(bytes32 ballotId, uint32 epoch);

    event BallotAnchored(
        bytes32 indexed ballotId,
        uint32 indexed epoch,
        bytes32 billContentHash,
        bytes32 headHash,
        bytes32 tallyHash,
        bytes32 merkleRoot,
        uint64 voteCount,
        uint64 anchoredAt
    );

    constructor(address initialOwner) Ownable(initialOwner) {}

    function anchor(
        bytes32 ballotId,
        uint32 epoch,
        bytes32 billContentHash,
        bytes32 headHash,
        bytes32 tallyHash,
        bytes32 merkleRoot,
        uint64 voteCount
    ) external onlyOwner {
        if (ballotId == bytes32(0)) revert InvalidBallotId();
        if (epoch == 0) revert InvalidEpoch();
        if (_anchors[ballotId][epoch].anchoredAt != 0) {
            revert EpochAlreadyAnchored(ballotId, epoch);
        }

        uint64 ts = uint64(block.timestamp);
        _anchors[ballotId][epoch] = Anchor({
            billContentHash: billContentHash,
            headHash: headHash,
            tallyHash: tallyHash,
            merkleRoot: merkleRoot,
            voteCount: voteCount,
            anchoredAt: ts
        });

        if (epoch > latestEpoch[ballotId]) {
            latestEpoch[ballotId] = epoch;
        }

        emit BallotAnchored(
            ballotId,
            epoch,
            billContentHash,
            headHash,
            tallyHash,
            merkleRoot,
            voteCount,
            ts
        );
    }

    function getAnchor(bytes32 ballotId, uint32 epoch) external view returns (Anchor memory) {
        return _anchors[ballotId][epoch];
    }

    function isAnchored(bytes32 ballotId, uint32 epoch) external view returns (bool) {
        return _anchors[ballotId][epoch].anchoredAt != 0;
    }
}
