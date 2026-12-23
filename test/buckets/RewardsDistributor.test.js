import { expect } from "chai";
import hre from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { DAY, deploy, e, mintPass, rewardTree } from "../helpers/relaunch.js";
const { ethers } = hre;

const DELAY = 2 * DAY;
const MAX_CLAIM = e(30_000_000);

describe("RewardsDistributor", function () {
    let timelock, guardian, poster, attestor, treasury, contrib, liquidity, alice, bob, carol, outsider;
    let pass, dist, token, ids;

    beforeEach(async function () {
        [timelock, guardian, poster, attestor, treasury, contrib, liquidity, alice, bob, carol, outsider] =
            await ethers.getSigners();
        pass = await deploy("HumanPass", timelock.address, guardian.address, attestor.address, 50);
        dist = await deploy("RewardsDistributor",
            timelock.address, guardian.address, poster.address, await pass.getAddress(), MAX_CLAIM);
        token = await deploy("UTPGenesisToken", timelock.address, await dist.getAddress(), treasury.address,
            contrib.address, liquidity.address);
        await dist.setToken(await token.getAddress());
        ids = [];
        for (const [i, u] of [alice, bob, carol].entries()) ids.push(await mintPass(pass, attestor, u, `r-${i}`));
    });

    /** Posts a root paying amounts[i] to pass i; returns the epoch and its tree. */
    async function post(amounts) {
        const epoch = (await dist.epochCount()) + 1n;
        const tree = rewardTree(epoch, amounts.map((amount, i) => [ids[i], amount]));
        await dist.connect(poster).postRoot(tree.root, `ipfs://inputs-${epoch}`);
        return { epoch, tree };
    }

    const claim = (user, { epoch, tree }, index, amount) =>
        dist.connect(user).claim(epoch, amount, tree.proof(index));

    describe("caps", function () {
        it("releases exactly 60M in a year, then nothing more until the next year", async function () {
            const amounts = [MAX_CLAIM, MAX_CLAIM, 1n];
            const ep = await post(amounts);
            await time.increase(DELAY);
            await claim(alice, ep, 0, amounts[0]);
            await claim(bob, ep, 1, amounts[1]);
            await expect(claim(carol, ep, 2, 1n)).to.be.revertedWithCustomError(dist, "YearlyCapExceeded");
            await time.increase(365 * DAY);
            await claim(carol, ep, 2, 1n);
            expect(await token.balanceOf(carol.address)).to.equal(1n);
        });

        it("rejects a claim above the per-claim maximum", async function () {
            const ep = await post([MAX_CLAIM + 1n]);
            await time.increase(DELAY);
            await expect(claim(alice, ep, 0, MAX_CLAIM + 1n)).to.be.revertedWithCustomError(dist, "ClaimTooLarge");
        });

        it("lets only the timelock change the per-claim maximum", async function () {
            await expect(dist.connect(poster).setMaxPerClaim(1n)).to.be.revertedWithCustomError(dist, "NotTimelock");
            await dist.connect(timelock).setMaxPerClaim(e(1));
            const ep = await post([e(2)]);
            await time.increase(DELAY);
            await expect(claim(alice, ep, 0, e(2))).to.be.revertedWithCustomError(dist, "ClaimTooLarge");
        });
    });

    describe("claims", function () {
        it("pays a pass holder while transfers are locked and records lifetime reputation", async function () {
            const first = await post([e(2), e(1)]);
            const second = await post([e(3)]);
            await time.increase(DELAY);
            await expect(claim(alice, first, 0, e(2)))
                .to.emit(dist, "Claimed").withArgs(first.epoch, ids[0], alice.address, e(2));
            await claim(alice, second, 0, e(3));
            expect(await token.balanceOf(alice.address)).to.equal(e(5));
            expect(await dist.earned(ids[0])).to.equal(e(5));
            await expect(token.connect(alice).transfer(bob.address, 1n))
                .to.be.revertedWithCustomError(token, "TransfersLocked");
            expect(await token.transfersUnlocked()).to.equal(false);
        });

        it("refuses a second claim for the same epoch and pass", async function () {
            const ep = await post([e(2)]);
            await time.increase(DELAY);
            await claim(alice, ep, 0, e(2));
            await expect(claim(alice, ep, 0, e(2))).to.be.revertedWithCustomError(dist, "AlreadyClaimed");
        });

        it("refuses a caller without a pass, another pass's leaf, and a wrong amount", async function () {
            const ep = await post([e(2), e(1)]);
            await time.increase(DELAY);
            await expect(claim(outsider, ep, 0, e(2))).to.be.revertedWithCustomError(dist, "NoPass");
            await expect(claim(bob, ep, 0, e(2))).to.be.revertedWithCustomError(dist, "BadProof");
            await expect(claim(alice, ep, 0, e(3))).to.be.revertedWithCustomError(dist, "BadProof");
        });

        it("does not let a revoked holder claim", async function () {
            const ep = await post([e(2)]);
            await time.increase(DELAY);
            await pass.connect(timelock).revoke(ids[0]);
            await expect(claim(alice, ep, 0, e(2))).to.be.revertedWithCustomError(dist, "NoPass");
        });
    });

    describe("roots", function () {
        it("lets only the poster or the timelock post, and rejects an empty root", async function () {
            const root = ethers.id("root");
            await expect(dist.connect(outsider).postRoot(root, "u")).to.be.revertedWithCustomError(dist, "NotPoster");
            await expect(dist.connect(poster).postRoot(ethers.ZeroHash, "u"))
                .to.be.revertedWithCustomError(dist, "EmptyRoot");
            await dist.connect(timelock).postRoot(root, "u");
            await dist.connect(timelock).setPoster(outsider.address);
            await dist.connect(outsider).postRoot(root, "u");
            await expect(dist.connect(poster).postRoot(root, "u")).to.be.revertedWithCustomError(dist, "NotPoster");
            await expect(dist.connect(outsider).setPoster(poster.address))
                .to.be.revertedWithCustomError(dist, "NotTimelock");
        });

        it("opens a root exactly 48 hours after posting", async function () {
            const ep = await post([e(2)]);
            const postedAt = await time.latest();
            await time.setNextBlockTimestamp(postedAt + DELAY - 1);
            await expect(claim(alice, ep, 0, e(2))).to.be.revertedWithCustomError(dist, "NotClaimableYet");
            await time.setNextBlockTimestamp(postedAt + DELAY);
            await claim(alice, ep, 0, e(2));
        });

        it("never pays from a cancelled root", async function () {
            const byGuardian = await post([e(2)]);
            const byTimelock = await post([e(2)]);
            await dist.connect(guardian).cancelRoot(byGuardian.epoch);
            await dist.connect(timelock).cancelRoot(byTimelock.epoch);
            await time.increase(DELAY);
            for (const ep of [byGuardian, byTimelock]) {
                await expect(claim(alice, ep, 0, e(2))).to.be.revertedWithCustomError(dist, "RootCancelled");
            }
        });

        it("cannot be cancelled by others, once open, or when it does not exist", async function () {
            const ep = await post([e(2)]);
            await expect(dist.connect(poster).cancelRoot(ep.epoch))
                .to.be.revertedWithCustomError(dist, "NotGuardianOrTimelock");
            await expect(dist.connect(guardian).cancelRoot(99)).to.be.revertedWithCustomError(dist, "UnknownEpoch");
            await expect(claim(alice, { ...ep, epoch: 99n }, 0, e(2)))
                .to.be.revertedWithCustomError(dist, "UnknownEpoch");
            await time.increase(DELAY);
            await expect(dist.connect(guardian).cancelRoot(ep.epoch))
                .to.be.revertedWithCustomError(dist, "AlreadyClaimable");
        });
    });

    describe("token binding", function () {
        it("binds the token once, by the deployer only", async function () {
            const fresh = await deploy("RewardsDistributor",
                timelock.address, guardian.address, poster.address, await pass.getAddress(), MAX_CLAIM);
            const address = await token.getAddress();
            await expect(fresh.connect(outsider).setToken(address)).to.be.revertedWithCustomError(fresh, "NotDeployer");
            await expect(fresh.setToken(ethers.ZeroAddress)).to.be.revertedWithCustomError(fresh, "ZeroAddress");
            await fresh.setToken(address);
            await expect(fresh.setToken(address)).to.be.revertedWithCustomError(fresh, "TokenAlreadySet");
        });
    });
});
