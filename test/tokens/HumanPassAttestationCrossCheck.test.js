import { expect } from "chai";
import hre from "hardhat";
import { encodePacked, getAddress, keccak256, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const { ethers } = hre;

const TEST_ATTESTOR_PRIVATE_KEY = keccak256(toHex("utp-test-humanpass-attestor-key"));
const HUMAN_PASS_NULLIFIER_DOMAIN = "UTP_ALPHA_HUMANPASS_V1";
const HUMAN_PASS_EIP712_TYPES = {
  Mint: [
    { name: "to", type: "address" },
    { name: "nullifierHash", type: "bytes32" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
};

describe("HumanPass EIP-712 viem attestation cross-check", function () {
  it("mints cleanly on HumanPass.sol using viem signTypedData + UTP_ALPHA_HUMANPASS_V1 nullifier derivation", async function () {
    const [, timelock, guardian, alice, bob] = await ethers.getSigners();
    const attestorAccount = privateKeyToAccount(TEST_ATTESTOR_PRIVATE_KEY);

    const Factory = await ethers.getContractFactory("HumanPass");
    const pass = await Factory.deploy(
      timelock.address,
      guardian.address,
      attestorAccount.address,
      10
    );
    const verifyingContract = getAddress(await pass.getAddress());
    const net = await ethers.provider.getNetwork();
    const chainId = Number(net.chainId);

    const userId = "550e8400-e29b-41d4-a716-446655440000";
    const nullifierHash = keccak256(
      encodePacked(["string", "string"], [HUMAN_PASS_NULLIFIER_DOMAIN, userId])
    );

    const latest = await ethers.provider.getBlock("latest");
    const deadline = BigInt(latest.timestamp + 900);
    const nonce = await pass.mintNonce(nullifierHash);

    const signature = await attestorAccount.signTypedData({
      domain: {
        name: "HumanPass",
        version: "1",
        chainId,
        verifyingContract,
      },
      types: HUMAN_PASS_EIP712_TYPES,
      primaryType: "Mint",
      message: {
        to: getAddress(alice.address),
        nullifierHash,
        nonce,
        deadline,
      },
    });

    await pass.connect(alice).mint(alice.address, nullifierHash, deadline, signature);
    expect(await pass.balanceOf(alice.address)).to.equal(1n);
    expect(await pass.getVotes(alice.address)).to.equal(1n);
    expect(await pass.passOfNullifier(nullifierHash)).to.equal(1n);
    expect(await pass.mintNonce(nullifierHash)).to.equal(1n);

    // Revoke then re-attest with nonce 1 to Bob's wallet using viem
    await pass.connect(timelock).revoke(1n);
    const recoveryNonce = await pass.mintNonce(nullifierHash);
    expect(recoveryNonce).to.equal(1n);

    const recoverySig = await attestorAccount.signTypedData({
      domain: {
        name: "HumanPass",
        version: "1",
        chainId,
        verifyingContract,
      },
      types: HUMAN_PASS_EIP712_TYPES,
      primaryType: "Mint",
      message: {
        to: getAddress(bob.address),
        nullifierHash,
        nonce: recoveryNonce,
        deadline,
      },
    });

    await pass.connect(bob).mint(bob.address, nullifierHash, deadline, recoverySig);
    expect(await pass.balanceOf(bob.address)).to.equal(1n);
    expect(await pass.passOfHolder(bob.address)).to.equal(2n);
  });
});
