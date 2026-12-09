const { expect } = require("chai");
const { ethers } = require("hardhat");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");

describe("VoteAnchor", function () {
  let voteAnchor;
  let owner;
  let other;

  const ballotId = ethers.keccak256(ethers.toUtf8Bytes("ballot-0001"));
  const billContentHash = ethers.keccak256(ethers.toUtf8Bytes("bill-text-v1"));
  const headHash1 = ethers.keccak256(ethers.toUtf8Bytes("chain-head-1"));
  const tallyHash1 = ethers.keccak256(ethers.toUtf8Bytes("tally-1"));
  const merkleRoot1 = ethers.keccak256(ethers.toUtf8Bytes("merkle-1"));

  const headHash2 = ethers.keccak256(ethers.toUtf8Bytes("chain-head-2"));
  const tallyHash2 = ethers.keccak256(ethers.toUtf8Bytes("tally-2"));
  const merkleRoot2 = ethers.keccak256(ethers.toUtf8Bytes("merkle-2"));

  beforeEach(async function () {
    [owner, other] = await ethers.getSigners();
    const VoteAnchor = await ethers.getContractFactory("VoteAnchor");
    voteAnchor = await VoteAnchor.deploy(owner.address);
    await voteAnchor.waitForDeployment();
  });

  it("anchors a ballot epoch, emits BallotAnchored, and stores all fields", async function () {
    await expect(
      voteAnchor.anchor(ballotId, 1, billContentHash, headHash1, tallyHash1, merkleRoot1, 42)
    )
      .to.emit(voteAnchor, "BallotAnchored")
      .withArgs(ballotId, 1, billContentHash, headHash1, tallyHash1, merkleRoot1, 42, anyValue);

    expect(await voteAnchor.isAnchored(ballotId, 1)).to.equal(true);
    expect(await voteAnchor.latestEpoch(ballotId)).to.equal(1);

    const stored = await voteAnchor.getAnchor(ballotId, 1);
    expect(stored.billContentHash).to.equal(billContentHash);
    expect(stored.headHash).to.equal(headHash1);
    expect(stored.tallyHash).to.equal(tallyHash1);
    expect(stored.merkleRoot).to.equal(merkleRoot1);
    expect(stored.voteCount).to.equal(42n);
    expect(stored.anchoredAt).to.be.greaterThan(0n);
  });

  it("supports multiple epochs without mutating prior epochs", async function () {
    await voteAnchor.anchor(ballotId, 1, billContentHash, headHash1, tallyHash1, merkleRoot1, 10);
    await voteAnchor.anchor(ballotId, 2, billContentHash, headHash2, tallyHash2, merkleRoot2, 25);

    expect(await voteAnchor.latestEpoch(ballotId)).to.equal(2);
    expect((await voteAnchor.getAnchor(ballotId, 1)).headHash).to.equal(headHash1);
    expect((await voteAnchor.getAnchor(ballotId, 2)).headHash).to.equal(headHash2);
    expect((await voteAnchor.getAnchor(ballotId, 2)).voteCount).to.equal(25n);
  });

  it("rejects overwriting an already anchored epoch", async function () {
    await voteAnchor.anchor(ballotId, 1, billContentHash, headHash1, tallyHash1, merkleRoot1, 10);

    await expect(
      voteAnchor.anchor(ballotId, 1, billContentHash, headHash2, tallyHash2, merkleRoot2, 11)
    )
      .to.be.revertedWithCustomError(voteAnchor, "EpochAlreadyAnchored")
      .withArgs(ballotId, 1);
  });

  it("rejects non-owner callers", async function () {
    await expect(
      voteAnchor
        .connect(other)
        .anchor(ballotId, 1, billContentHash, headHash1, tallyHash1, merkleRoot1, 10)
    )
      .to.be.revertedWithCustomError(voteAnchor, "OwnableUnauthorizedAccount")
      .withArgs(other.address);
  });

  it("rejects zero ballotId and epoch 0", async function () {
    await expect(
      voteAnchor.anchor(ethers.ZeroHash, 1, billContentHash, headHash1, tallyHash1, merkleRoot1, 1)
    ).to.be.revertedWithCustomError(voteAnchor, "InvalidBallotId");

    await expect(
      voteAnchor.anchor(ballotId, 0, billContentHash, headHash1, tallyHash1, merkleRoot1, 1)
    ).to.be.revertedWithCustomError(voteAnchor, "InvalidEpoch");
  });
});
