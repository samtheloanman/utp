import { expect } from "chai";
import hre from "hardhat";
import { mine, time } from "@nomicfoundation/hardhat-network-helpers";
import core from "../../scripts/lib/deploy-core.cjs";
import relaunch from "../../scripts/lib/deploy-relaunch.cjs";
const { ethers } = hre;
const { verifyCore } = core;
const { deployRelaunch, verifyRelaunch } = relaunch;

describe("Relaunch deployment (deployRelaunch)", function () {
    let deployer, attestor, rewards, contrib, liquidity, steward, v1, v2, member;
    let r, base;

    async function mintTo(user, label) {
        const { pass } = r.contracts;
        const net = await ethers.provider.getNetwork();
        const n = ethers.id(label);
        const deadline = (await time.latest()) + 3600;
        const sig = await attestor.signTypedData(
            { name: "HumanPass", version: "1", chainId: net.chainId, verifyingContract: r.addresses.HumanPass },
            { Mint: [
                { name: "to", type: "address" }, { name: "nullifierHash", type: "bytes32" },
                { name: "nonce", type: "uint256" }, { name: "deadline", type: "uint256" },
            ] },
            { to: user.address, nullifierHash: n, nonce: 0, deadline }
        );
        await pass.mint(user.address, n, deadline, sig);
    }

    beforeEach(async function () {
        [deployer, attestor, rewards, contrib, liquidity, steward, v1, v2, member] = await ethers.getSigners();
        base = {
            attestor: attestor.address,
            rewardsDistributor: rewards.address,
            contributorVault: contrib.address,
            liquidityVault: liquidity.address,
            stewards: [steward.address],
            stewardExpiry: (await time.latest()) + 100000,
            votingPeriod: 10,
            timelockMinDelay: 60,
        };
        r = await deployRelaunch(ethers, deployer, base);
    });

    it("holds every core and relaunch invariant", async function () {
        expect(await verifyCore(r, deployer.address)).to.be.greaterThan(0);
        expect(await verifyRelaunch(r)).to.equal(11);
    });

    it("refuses to deploy without step B addresses or a steward", async function () {
        await expect(deployRelaunch(ethers, deployer, { ...base, rewardsDistributor: undefined }))
            .to.be.rejectedWith("rewardsDistributor");
        await expect(deployRelaunch(ethers, deployer, { ...base, stewards: [] })).to.be.rejectedWith("steward");
    });

    it("a steward proposes and three passes execute; a plain member cannot propose", async function () {
        const { governance, pass, token } = r.contracts;
        for (const [i, u] of [steward, v1, v2, member].entries()) await mintTo(u, `p-${i}`);
        await mine(1);
        const t = [r.addresses.UTPGenesisToken], v = [0];
        const cd = [token.interface.encodeFunctionData("unlockTransfers")];
        const desc = "Unlock UTP transfers";
        await expect(governance.connect(member).propose(t, v, cd, desc))
            .to.be.revertedWithCustomError(governance, "ProposerNotAllowed");
        await governance.connect(steward).propose(t, v, cd, desc);
        const id = await governance.hashProposal(t, v, cd, ethers.id(desc));
        await mine(2);
        for (const u of [steward, v1, v2]) await governance.connect(u).castVote(id, 1);
        await mine(11);
        await governance.queue(t, v, cd, ethers.id(desc));
        await time.increase(61);
        await governance.execute(t, v, cd, ethers.id(desc));
        expect(await token.transfersUnlocked()).to.equal(true);
        expect(await pass.getVotes(member.address)).to.equal(1n);
    });
});
