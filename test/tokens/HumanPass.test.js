import { expect } from "chai";
import hre from "hardhat";
const { ethers } = hre;

describe("HumanPass", function () {
    let pass, timelock, guardian, attestor, alice, bob, other;
    const N1 = ethers.id("nullifier-1");
    const N2 = ethers.id("nullifier-2");

    async function sign(signer, to, nullifier, deadline, nonceOverride) {
        const net = await ethers.provider.getNetwork();
        const nonce = nonceOverride ?? (await pass.mintNonce(nullifier));
        return signer.signTypedData(
            { name: "HumanPass", version: "1", chainId: net.chainId, verifyingContract: await pass.getAddress() },
            { Mint: [
                { name: "to", type: "address" },
                { name: "nullifierHash", type: "bytes32" },
                { name: "nonce", type: "uint256" },
                { name: "deadline", type: "uint256" },
            ] },
            { to, nullifierHash: nullifier, nonce, deadline }
        );
    }

    async function future() {
        return (await ethers.provider.getBlock("latest")).timestamp + 3600;
    }

    async function mintFor(user, nullifier) {
        const d = await future();
        const sig = await sign(attestor, user.address, nullifier, d);
        await pass.connect(user).mint(user.address, nullifier, d, sig);
    }

    beforeEach(async function () {
        [timelock, guardian, attestor, alice, bob, other] = await ethers.getSigners();
        const F = await ethers.getContractFactory("HumanPass");
        pass = await F.deploy(timelock.address, guardian.address, attestor.address, 3);
    });

    it("mints one pass and self-delegates one vote", async function () {
        await mintFor(alice, N1);
        expect(await pass.balanceOf(alice.address)).to.equal(1n);
        expect(await pass.getVotes(alice.address)).to.equal(1n);
    });

    it("reverts transfer, approval and delegation (including delegateBySig)", async function () {
        await mintFor(alice, N1);
        await expect(pass.connect(alice).transferFrom(alice.address, bob.address, 1))
            .to.be.revertedWithCustomError(pass, "NonTransferable");
        await expect(pass.connect(alice).approve(bob.address, 1)).to.be.revertedWithCustomError(pass, "NonTransferable");
        await expect(pass.connect(alice).setApprovalForAll(bob.address, true))
            .to.be.revertedWithCustomError(pass, "NonTransferable");
        await expect(pass.connect(alice).delegate(bob.address)).to.be.revertedWithCustomError(pass, "DelegationDisabled");
        await expect(pass.delegateBySig(bob.address, 0, 0, 27, ethers.ZeroHash, ethers.ZeroHash))
            .to.be.revertedWithCustomError(pass, "DelegationDisabled");
    });

    it("rejects a duplicate nullifier and a second pass for one wallet", async function () {
        await mintFor(alice, N1);
        const d = await future();
        await expect(pass.mint(bob.address, N1, d, await sign(attestor, bob.address, N1, d)))
            .to.be.revertedWithCustomError(pass, "NullifierInUse");
        await expect(pass.mint(alice.address, N2, d, await sign(attestor, alice.address, N2, d)))
            .to.be.revertedWithCustomError(pass, "AlreadyHolder");
    });

    it("rejects bad signer, wrong recipient and expired attestation", async function () {
        const d = await future();
        await expect(pass.mint(alice.address, N1, d, await sign(other, alice.address, N1, d)))
            .to.be.revertedWithCustomError(pass, "BadSignature");
        await expect(pass.mint(bob.address, N1, d, await sign(attestor, alice.address, N1, d)))
            .to.be.revertedWithCustomError(pass, "BadSignature");
        const past = (await ethers.provider.getBlock("latest")).timestamp - 1;
        await expect(pass.mint(alice.address, N1, past, await sign(attestor, alice.address, N1, past)))
            .to.be.revertedWithCustomError(pass, "Expired");
    });

    it("revoke frees the nullifier for one re-mint and blocks replay of the old attestation", async function () {
        const d = await future();
        const oldSig = await sign(attestor, alice.address, N1, d);
        await pass.mint(alice.address, N1, d, oldSig);
        await expect(pass.connect(other).revoke(1)).to.be.revertedWithCustomError(pass, "NotTimelock");
        await pass.connect(timelock).revoke(1);
        expect(await pass.getVotes(alice.address)).to.equal(0n);
        // replay of spent attestation fails: nonce advanced
        await expect(pass.mint(alice.address, N1, d, oldSig)).to.be.revertedWithCustomError(pass, "BadSignature");
        // fresh attestation to a new wallet works once
        await mintFor(bob, N1);
        expect(await pass.getVotes(bob.address)).to.equal(1n);
        await expect(pass.mint(other.address, N1, d, await sign(attestor, other.address, N1, d)))
            .to.be.revertedWithCustomError(pass, "NullifierInUse");
    });

    it("guardian pauses minting but cannot revoke or rotate", async function () {
        await pass.connect(guardian).setMintPaused(true);
        const d = await future();
        await expect(pass.mint(alice.address, N1, d, await sign(attestor, alice.address, N1, d)))
            .to.be.revertedWithCustomError(pass, "MintingPaused");
        await expect(pass.connect(guardian).rotateAttestor(other.address))
            .to.be.revertedWithCustomError(pass, "NotTimelock");
        await expect(pass.connect(other).setMintPaused(false))
            .to.be.revertedWithCustomError(pass, "NotGuardianOrTimelock");
    });

    it("timelock rotates the attestor", async function () {
        await pass.connect(timelock).rotateAttestor(other.address);
        const d = await future();
        await expect(pass.mint(alice.address, N1, d, await sign(attestor, alice.address, N1, d)))
            .to.be.revertedWithCustomError(pass, "BadSignature");
        await pass.mint(alice.address, N1, d, await sign(other, alice.address, N1, d));
        expect(await pass.balanceOf(alice.address)).to.equal(1n);
    });

    it("enforces the daily mint limit", async function () {
        const signers = await ethers.getSigners();
        for (let i = 0; i < 3; i++) await mintFor(signers[6 + i], ethers.id(`n-${i}`));
        const u = signers[10];
        const d = await future();
        await expect(pass.mint(u.address, N2, d, await sign(attestor, u.address, N2, d)))
            .to.be.revertedWithCustomError(pass, "DailyLimit");
    });

    it("has no public mint path without attestation", async function () {
        expect(pass.interface.getFunction("safeMint")).to.equal(null);
        expect(pass.interface.fragments.filter((f) => f.name === "mint")).to.have.length(1);
    });
});
