import { expect } from "chai";
import hre from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { DAY, deploy, e } from "../helpers/relaunch.js";
const { ethers } = hre;

const YEAR = 365 * DAY;

describe("ContributorVault and LiquidityVault", function () {
    let timelock, rewards, treasury, dev, partner, outsider;
    let contrib, liquidity, token, tokenAddress;

    beforeEach(async function () {
        [timelock, rewards, treasury, dev, partner, outsider] = await ethers.getSigners();
        contrib = await deploy("ContributorVault", timelock.address);
        liquidity = await deploy("LiquidityVault", timelock.address);
        token = await deploy("UTPGenesisToken", timelock.address, rewards.address, treasury.address,
            await contrib.getAddress(), await liquidity.getAddress());
        tokenAddress = await token.getAddress();
        await contrib.setToken(tokenAddress);
        await liquidity.setToken(tokenAddress);
    });

    async function grant(amount) {
        const address = await contrib.createGrant.staticCall(dev.address, amount);
        await contrib.createGrant(dev.address, amount);
        const wallet = await ethers.getContractAt("ContributorVestingWallet", address);
        return { wallet, address, start: Number(await wallet.start()) };
    }

    const release = (wallet) => wallet["release(address)"](tokenAddress);

    describe("ContributorVault", function () {
        it("lets only the timelock create a grant", async function () {
            await expect(contrib.connect(outsider).createGrant(outsider.address, 1n))
                .to.be.revertedWithCustomError(contrib, "NotTimelock");
        });

        it("funds a new allow-listed vesting wallet that starts now", async function () {
            const { wallet, address, start } = await grant(e(4800));
            expect(start).to.equal(await time.latest());
            expect(await wallet.owner()).to.equal(dev.address);
            expect(await token.balanceOf(address)).to.equal(e(4800));
            expect(await token.isAllowedSender(address)).to.equal(true);
            expect(await token.balanceOf(await contrib.getAddress())).to.equal(e(100_000_000) - e(4800));
        });

        it("releases nothing before the 1-year cliff, then vests linearly over 4 years", async function () {
            const { wallet, start } = await grant(e(4800));
            await time.increaseTo(start + YEAR - 2);
            await release(wallet);
            expect(await token.balanceOf(dev.address)).to.equal(0n);
            await time.setNextBlockTimestamp(start + YEAR);
            await release(wallet);
            expect(await token.balanceOf(dev.address)).to.equal(e(1200));
            await time.setNextBlockTimestamp(start + 4 * YEAR);
            await release(wallet);
            expect(await token.balanceOf(dev.address)).to.equal(e(4800));
        });

        it("leaves released tokens locked with the beneficiary", async function () {
            const { wallet, start } = await grant(e(4800));
            await time.increaseTo(start + 4 * YEAR);
            await release(wallet);
            await expect(token.connect(dev).transfer(outsider.address, 1n))
                .to.be.revertedWithCustomError(token, "TransfersLocked");
        });

        it("cannot hand a vesting position to someone else while transfers are locked", async function () {
            const { wallet } = await grant(e(4800));
            await expect(wallet.connect(dev).transferOwnership(outsider.address))
                .to.be.revertedWithCustomError(wallet, "PositionLocked");
            await expect(wallet.connect(dev).renounceOwnership())
                .to.be.revertedWithCustomError(wallet, "PositionLocked");
            await token.connect(timelock).unlockTransfers();
            await expect(wallet.connect(outsider).transferOwnership(outsider.address))
                .to.be.revertedWithCustomError(wallet, "OwnableUnauthorizedAccount");
            await wallet.connect(dev).transferOwnership(outsider.address);
            expect(await wallet.owner()).to.equal(outsider.address);
        });
    });

    describe("LiquidityVault", function () {
        it("lets only the timelock release", async function () {
            await expect(liquidity.connect(outsider).release(outsider.address, 1n))
                .to.be.revertedWithCustomError(liquidity, "NotTimelock");
        });

        it("releases nothing while transfers are locked, even for the timelock", async function () {
            await expect(liquidity.connect(timelock).release(partner.address, 1n))
                .to.be.revertedWithCustomError(token, "TransfersLocked");
        });

        it("releases after the timelock unlocks transfers", async function () {
            await token.connect(timelock).unlockTransfers();
            await expect(liquidity.connect(timelock).release(partner.address, e(10)))
                .to.emit(liquidity, "Released").withArgs(partner.address, e(10));
            expect(await token.balanceOf(partner.address)).to.equal(e(10));
        });
    });
});
