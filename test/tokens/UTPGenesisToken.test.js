import { expect } from "chai";
import hre from "hardhat";
const { ethers } = hre;

describe("UTPGenesisToken", function () {
    let token, timelock, rewards, treasury, contrib, liquidity, alice, bob;
    const e = (n) => ethers.parseEther(n);

    beforeEach(async function () {
        [timelock, rewards, treasury, contrib, liquidity, alice, bob] = await ethers.getSigners();
        const F = await ethers.getContractFactory("UTPGenesisToken");
        token = await F.deploy(timelock.address, rewards.address, treasury.address, contrib.address, liquidity.address);
    });

    it("mints the fixed 1B supply into the four buckets", async function () {
        expect(await token.name()).to.equal("Uniting The People");
        expect(await token.symbol()).to.equal("UTP");
        expect(await token.totalSupply()).to.equal(e("1000000000"));
        expect(await token.balanceOf(rewards.address)).to.equal(e("600000000"));
        expect(await token.balanceOf(treasury.address)).to.equal(e("250000000"));
        expect(await token.balanceOf(contrib.address)).to.equal(e("100000000"));
        expect(await token.balanceOf(liquidity.address)).to.equal(e("50000000"));
    });

    it("has no mint or vote path", async function () {
        const names = token.interface.fragments.map((f) => f.name);
        expect(names).to.not.include("mint");
        expect(names).to.not.include("getVotes");
        expect(names).to.not.include("delegate");
    });

    it("lets each allowed sender transfer while locked", async function () {
        await token.connect(rewards).transfer(alice.address, e("1"));
        await token.connect(treasury).transfer(alice.address, e("1"));
        await token.connect(contrib).transfer(alice.address, e("1"));
        expect(await token.balanceOf(alice.address)).to.equal(e("3"));
    });

    it("blocks holders and the liquidity vault while locked, including transferFrom", async function () {
        await token.connect(rewards).transfer(alice.address, e("5"));
        await expect(token.connect(alice).transfer(bob.address, e("1"))).to.be.revertedWithCustomError(token, "TransfersLocked");
        await expect(token.connect(liquidity).transfer(bob.address, e("1"))).to.be.revertedWithCustomError(token, "TransfersLocked");
        await token.connect(alice).approve(bob.address, e("1"));
        await expect(token.connect(bob).transferFrom(alice.address, bob.address, e("1")))
            .to.be.revertedWithCustomError(token, "TransfersLocked");
    });

    it("lets only the contributor vault allow a vesting wallet", async function () {
        await expect(token.connect(alice).allowVestingWallet(alice.address)).to.be.revertedWithCustomError(token, "NotContributorVault");
        await token.connect(contrib).transfer(alice.address, e("2"));
        await token.connect(contrib).allowVestingWallet(alice.address);
        await token.connect(alice).transfer(bob.address, e("1"));
        expect(await token.balanceOf(bob.address)).to.equal(e("1"));
    });

    it("unlock is timelock-only and one-way", async function () {
        await expect(token.connect(alice).unlockTransfers()).to.be.revertedWithCustomError(token, "NotTimelock");
        await token.connect(timelock).unlockTransfers();
        await expect(token.connect(timelock).unlockTransfers()).to.be.revertedWithCustomError(token, "AlreadyUnlocked");
        await token.connect(rewards).transfer(alice.address, e("1"));
        await token.connect(alice).transfer(bob.address, e("1"));
        expect(await token.balanceOf(bob.address)).to.equal(e("1"));
        expect(token.interface.fragments.map((f) => f.name)).to.not.include("lockTransfers");
    });
});
