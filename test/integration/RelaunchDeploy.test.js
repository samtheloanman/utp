import { expect } from "chai";
import hre from "hardhat";
import { mine, time } from "@nomicfoundation/hardhat-network-helpers";
import core from "../../scripts/lib/deploy-core.cjs";
import relaunch from "../../scripts/lib/deploy-relaunch.cjs";
import { DAY, e, mintPass, rewardTree } from "../helpers/relaunch.js";
const { ethers } = hre;
const { verifyCore } = core;
const { deployRelaunch, verifyRelaunch, testnetParams, requiredBalance } = relaunch;

describe("Relaunch deployment (deployRelaunch)", function () {
    let deployer, attestor, poster, steward, v1, v2, member, dev, partner;
    let r, base;

    beforeEach(async function () {
        [deployer, attestor, poster, steward, v1, v2, member, dev, partner] = await ethers.getSigners();
        base = {
            attestor: attestor.address,
            rootPoster: poster.address,
            maxPerClaim: e(1000),
            stewards: [steward.address],
            stewardExpiry: (await time.latest()) + 3650 * DAY,
            votingPeriod: 10,
            timelockMinDelay: 60,
        };
        r = await deployRelaunch(ethers, deployer, base);
    });

    /** Mints passes for the steward, two voters and a plain member; returns the member's pass id. */
    async function enrol() {
        let passId;
        for (const [i, u] of [steward, v1, v2, member].entries()) {
            passId = await mintPass(r.contracts.pass, attestor, u, `p-${i}`);
        }
        await mine(1);
        return passId;
    }

    /** Runs one call through propose, vote, queue and execute. */
    async function pass(proposer, contract, fn, args) {
        const { governance } = r.contracts;
        const t = [await contract.getAddress()], v = [0];
        const cd = [contract.interface.encodeFunctionData(fn, args)];
        const desc = `${fn} ${await time.latest()}`;
        await governance.connect(proposer).propose(t, v, cd, desc);
        const id = await governance.hashProposal(t, v, cd, ethers.id(desc));
        await mine(2);
        for (const u of [steward, v1, v2]) await governance.connect(u).castVote(id, 1);
        await mine(11);
        await governance.queue(t, v, cd, ethers.id(desc));
        await time.increase(61);
        await governance.execute(t, v, cd, ethers.id(desc));
    }

    /** Posts a one-leaf root and claims it for the member once it opens. */
    async function claimReward(passId, amount) {
        const { distributor } = r.contracts;
        const epoch = (await distributor.epochCount()) + 1n;
        const tree = rewardTree(epoch, [[passId, amount]]);
        await distributor.connect(poster).postRoot(tree.root, "ipfs://inputs");
        await time.increase(2 * DAY);
        await distributor.connect(member).claim(epoch, amount, tree.proof(0));
    }

    it("holds every core and relaunch invariant", async function () {
        expect(await verifyCore(r, deployer.address)).to.be.greaterThan(0);
        expect(await verifyRelaunch(r)).to.equal(26);
    });

    it("fails verification when the attestor, guardian or steward expiry is not the one requested", async function () {
        for (const [key, value] of [["attestor", v1.address], ["guardian", v1.address], ["stewardExpiry", base.stewardExpiry + 1]]) {
            const wrong = { ...r, params: { ...r.params, [key]: value } };
            await expect(verifyRelaunch(wrong), key).to.be.rejectedWith("invariant(s) failed");
        }
    });

    it("refuses to estimate the deploy cost without a gas price", function () {
        expect(requiredBalance(2n)).to.equal(40_800_000n);
        for (const price of [null, undefined, 0n]) expect(() => requiredBalance(price)).to.throw("gas price");
    });

    it("refuses to deploy without a poster, a per-claim maximum or a steward", async function () {
        await expect(deployRelaunch(ethers, deployer, { ...base, rootPoster: undefined }))
            .to.be.rejectedWith("rootPoster");
        await expect(deployRelaunch(ethers, deployer, { ...base, maxPerClaim: undefined }))
            .to.be.rejectedWith("maxPerClaim");
        await expect(deployRelaunch(ethers, deployer, { ...base, stewards: [] })).to.be.rejectedWith("steward");
    });

    it("a steward proposes and three passes execute; a plain member cannot propose", async function () {
        const { governance, pass: humanPass, token } = r.contracts;
        await enrol();
        await expect(governance.connect(member).propose([r.addresses.UTPGenesisToken], [0],
            [token.interface.encodeFunctionData("unlockTransfers")], "Unlock"))
            .to.be.revertedWithCustomError(governance, "ProposerNotAllowed");
        await pass(steward, token, "unlockTransfers", []);
        expect(await token.transfersUnlocked()).to.equal(true);
        expect(await humanPass.getVotes(member.address)).to.equal(1n);
    });

    it("claimed rewards let a member propose once the DAO sets the reputation source", async function () {
        const { gate, distributor, token } = r.contracts;
        const passId = await enrol();
        await claimReward(passId, e(4));
        expect(await gate.canPropose(member.address)).to.equal(false);
        await pass(steward, gate, "setReputationSource", [r.addresses.RewardsDistributor]);
        expect(await gate.canPropose(member.address)).to.equal(true);
        await pass(member, distributor, "setMaxPerClaim", [e(5)]);
        expect(await distributor.maxPerClaim()).to.equal(e(5));
        expect(await token.balanceOf(member.address)).to.equal(e(4));
    });

    it("moves treasury UTP and creates a vesting grant by proposal while transfers are locked", async function () {
        const { dao, treasury, contributorVault, liquidityVault, token } = r.contracts;
        await enrol();
        const withdraw = treasury.interface.encodeFunctionData("withdrawERC20",
            [r.addresses.UTPGenesisToken, partner.address, e(10)]);
        await pass(steward, dao, "execute", [[r.addresses.Treasury], [0], [withdraw]]);
        expect(await token.balanceOf(partner.address)).to.equal(e(10));

        await pass(steward, contributorVault, "createGrant", [dev.address, e(400)]);
        const [grant] = await contributorVault.queryFilter(contributorVault.filters.GrantCreated());
        const wallet = await ethers.getContractAt("ContributorVestingWallet", grant.args.wallet);
        await time.increaseTo((await wallet.end()) + 1n);
        await wallet["release(address)"](r.addresses.UTPGenesisToken);
        expect(await token.balanceOf(dev.address)).to.equal(e(400));

        expect(await token.balanceOf(r.addresses.LiquidityVault)).to.equal(e(50_000_000));
        await expect(token.connect(partner).transfer(dev.address, 1n))
            .to.be.revertedWithCustomError(token, "TransfersLocked");
        await pass(steward, token, "unlockTransfers", []);
        await pass(steward, liquidityVault, "release", [partner.address, e(1)]);
        expect(await token.balanceOf(partner.address)).to.equal(e(11));
    });

    it("builds testnet parameters only from complete, valid and separate roles", async function () {
        const now = 1_800_000_000;
        const env = {
            HUMANPASS_ATTESTOR_ADDRESS: attestor.address,
            ROOT_POSTER_ADDRESS: poster.address,
            GUARDIAN_ADDRESS: v1.address,
            STEWARD_ADDRESSES: `${steward.address}, ${v2.address}`,
            MAX_PER_CLAIM_UTP: "1000",
        };
        const build = (over) => () => testnetParams(ethers, { ...env, ...over }, deployer.address, now);

        const p = build({})();
        expect(p.stewards).to.deep.equal([steward.address, v2.address]);
        expect(p.maxPerClaim).to.equal(e(1000));
        expect(p.stewardExpiry).to.equal(now + 90 * DAY);

        for (const name of Object.keys(env)) expect(build({ [name]: "" }), name).to.throw(`Missing ${name}`);
        expect(build({ STEWARD_ADDRESSES: "veda" })).to.throw("not a valid address");
        expect(build({ GUARDIAN_ADDRESS: deployer.address })).to.throw("four different accounts");

        expect(p.votingPeriod).to.equal(2880);
        expect(build({ RSK_TESTNET_VOTING_PERIOD: "20" })().votingPeriod).to.equal(20);
        for (const bad of ["0", "-5", "1.5", "abc", "4294967296"]) {
            expect(build({ RSK_TESTNET_VOTING_PERIOD: bad }), bad).to.throw("RSK_TESTNET_VOTING_PERIOD");
        }
        for (const bad of ["0", "-1"]) expect(build({ MAX_PER_CLAIM_UTP: bad }), bad).to.throw("MAX_PER_CLAIM_UTP");
    });
});
