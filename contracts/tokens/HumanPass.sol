// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ERC721Votes} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Votes.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/// @title HumanPass
/// @notice Non-transferable one-person-one-vote pass (DAO relaunch spec 2026-12-06, step A).
/// Minted against an EIP-712 attestation bound to chain, contract, recipient and a
/// per-nullifier nonce. Transfers, approvals and delegation revert. Revoke and attestor
/// rotation are timelock-only; the guardian may only pause minting.
contract HumanPass is ERC721, EIP712, ERC721Votes {
    bytes32 public constant MINT_TYPEHASH =
        keccak256("Mint(address to,bytes32 nullifierHash,uint256 nonce,uint256 deadline)");

    address public immutable timelock;
    address public immutable guardian;
    address public attestor;
    uint256 public immutable dailyMintLimit;
    bool public mintPaused;

    uint256 private _nextId = 1;
    mapping(bytes32 => uint256) public passOfNullifier; // 0 = free
    mapping(uint256 => bytes32) public nullifierOfPass;
    mapping(address => uint256) public passOfHolder; // 0 = none
    mapping(bytes32 => uint256) public mintNonce;
    mapping(uint256 => uint256) public mintedOnDay;

    event PassMinted(address indexed to, uint256 indexed tokenId, bytes32 indexed nullifierHash);
    event PassRevoked(uint256 indexed tokenId, bytes32 indexed nullifierHash);
    event AttestorRotated(address indexed previous, address indexed next);
    event MintPaused(bool paused);

    error NonTransferable();
    error DelegationDisabled();
    error NotTimelock();
    error NotGuardianOrTimelock();
    error MintingPaused();
    error Expired();
    error BadSignature();
    error NullifierInUse();
    error AlreadyHolder();
    error DailyLimit();
    error ZeroAddress();

    constructor(address timelock_, address guardian_, address attestor_, uint256 dailyMintLimit_)
        ERC721("Uniting The People HumanPass", "UTPPASS")
        EIP712("HumanPass", "1")
    {
        if (timelock_ == address(0) || attestor_ == address(0)) revert ZeroAddress();
        timelock = timelock_;
        guardian = guardian_;
        attestor = attestor_;
        dailyMintLimit = dailyMintLimit_;
    }

    modifier onlyTimelock() {
        if (msg.sender != timelock) revert NotTimelock();
        _;
    }

    // ---- minting ----

    function mint(address to, bytes32 nullifierHash, uint256 deadline, bytes calldata attestorSig)
        external
        returns (uint256 tokenId)
    {
        if (mintPaused) revert MintingPaused();
        if (block.timestamp > deadline) revert Expired();
        if (passOfNullifier[nullifierHash] != 0) revert NullifierInUse();
        if (balanceOf(to) != 0) revert AlreadyHolder();

        uint256 nonce = mintNonce[nullifierHash];
        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(MINT_TYPEHASH, to, nullifierHash, nonce, deadline)));
        (address signer, ECDSA.RecoverError err,) = ECDSA.tryRecover(digest, attestorSig);
        if (err != ECDSA.RecoverError.NoError || signer != attestor) revert BadSignature();

        uint256 day = block.timestamp / 1 days;
        if (mintedOnDay[day] >= dailyMintLimit) revert DailyLimit();
        mintedOnDay[day] += 1;

        mintNonce[nullifierHash] = nonce + 1;
        tokenId = _nextId++;
        passOfNullifier[nullifierHash] = tokenId;
        nullifierOfPass[tokenId] = nullifierHash;
        passOfHolder[to] = tokenId;
        _safeMint(to, tokenId);
        _delegate(to, to);
        emit PassMinted(to, tokenId, nullifierHash);
    }

    // ---- timelock / guardian ----

    function revoke(uint256 tokenId) external onlyTimelock {
        bytes32 n = nullifierOfPass[tokenId];
        delete passOfHolder[ownerOf(tokenId)];
        _burn(tokenId);
        delete passOfNullifier[n];
        delete nullifierOfPass[tokenId];
        emit PassRevoked(tokenId, n);
    }

    function rotateAttestor(address next) external onlyTimelock {
        if (next == address(0)) revert ZeroAddress();
        emit AttestorRotated(attestor, next);
        attestor = next;
    }

    function setMintPaused(bool paused) external {
        if (msg.sender != guardian && msg.sender != timelock) revert NotGuardianOrTimelock();
        mintPaused = paused;
        emit MintPaused(paused);
    }

    // ---- disabled surface ----

    function approve(address, uint256) public pure override {
        revert NonTransferable();
    }

    function setApprovalForAll(address, bool) public pure override {
        revert NonTransferable();
    }

    function delegate(address) public pure override {
        revert DelegationDisabled();
    }

    function delegateBySig(address, uint256, uint256, uint8, bytes32, bytes32) public pure override {
        revert DelegationDisabled();
    }

    // ---- overrides ----

    function _update(address to, uint256 tokenId, address auth)
        internal
        override(ERC721, ERC721Votes)
        returns (address)
    {
        address from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0)) revert NonTransferable();
        return super._update(to, tokenId, auth);
    }

    function _increaseBalance(address account, uint128 value) internal override(ERC721, ERC721Votes) {
        super._increaseBalance(account, value);
    }
}
