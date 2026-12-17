import { expect } from "chai";
import hre from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
const { ethers } = hre;

describe("ProposerGate", function () {
    let timelock, attestor, steward, member, outsider, stewardNoPass;
    let pass, gate, rep, expiry;
    const MIN = ethers.parseEther("3.5");

    async function mintTo(user, label) {
        const net = await ethers.provider.getNetwork();
        const n = ethers.id(label);
        const deadline = (await time.latest()) + 3600;
        const sig = await attestor.signTypedData(
            { name: "HumanPass", version: "1", chainId: net.chainId, verifyingContract: await pass.getAddress() },
            { Mint: [
                { name: "to", type: "address" }, { name: "nullifierHash", type: "bytes32" },
                { name: "nonce", type: "uint256" }, { name: "deadline", type: "uint256" },
            ] },
            { to: user.address, nullifierHash: n, nonce: await pass.mintNonce(n), deadline }
        );
        await pass.mint(user.address, n, deadline, sig);
    }

    beforeEach(async function () {
        [timelock, attestor, steward, member, outsider, stewardNoPass] = await ethers.getSigners();
        pass = await (await ethers.getContractFactory("HumanPass"))
            .deploy(timelock.address, ethers.ZeroAddress, attestor.address, 50);
        expiry = (await time.latest()) + 1000;
        gate = await (await ethers.getContractFactory("ProposerGate"))
            .deploy(timelock.address, await pass.getAddress(), MIN, [steward.address, stewardNoPass.address], expiry);
        rep = await (await ethers.getContractFactory("MockReputation")).deploy();
        await mintTo(steward, "steward");
        await mintTo(member, "member");
    });

    it("allows a steward with a pass until the term expires", async function () {
        expect(await gate.canPropose(steward.address)).to.equal(true);
        await time.increaseTo(expiry);
        expect(await gate.canPropose(steward.address)).to.equal(false);
    });

    it("refuses a steward without a pass and anyone with no pass", async function () {
        expect(await gate.canPropose(stewardNoPass.address)).to.equal(false);
        expect(await gate.canPropose(outsider.address)).to.equal(false);
    });

    it("refuses a pass holder while no reputation source is set", async function () {
        expect(await gate.canPropose(member.address)).to.equal(false);
    });

    it("allows a pass holder at the reputation threshold, not below it", async function () {
        await gate.connect(timelock).setReputationSource(await rep.getAddress());
        const id = await pass.passOfHolder(member.address);
        await rep.setEarned(id, MIN - 1n);
        expect(await gate.canPropose(member.address)).to.equal(false);
        await rep.setEarned(id, MIN);
        expect(await gate.canPropose(member.address)).to.equal(true);
    });

    it("a revoked pass loses the right even with reputation", async function () {
        await gate.connect(timelock).setReputationSource(await rep.getAddress());
        const id = await pass.passOfHolder(member.address);
        await rep.setEarned(id, MIN);
        await pass.connect(timelock).revoke(id);
        expect(await pass.passOfHolder(member.address)).to.equal(0n);
        expect(await gate.canPropose(member.address)).to.equal(false);
    });

    it("only the timelock changes stewards, source and threshold", async function () {
        await expect(gate.connect(outsider).setSteward(outsider.address, expiry)).to.be.revertedWithCustomError(gate, "NotTimelock");
        await expect(gate.connect(outsider).setReputationSource(outsider.address)).to.be.revertedWithCustomError(gate, "NotTimelock");
        await expect(gate.connect(outsider).setMinReputation(0)).to.be.revertedWithCustomError(gate, "NotTimelock");
        await gate.connect(timelock).setSteward(steward.address, 0);
        expect(await gate.canPropose(steward.address)).to.equal(false);
    });
});
