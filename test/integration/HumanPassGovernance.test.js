import { expect } from "chai";
import hre from "hardhat";
import { mine, time } from "@nomicfoundation/hardhat-network-helpers";
const { ethers } = hre;

const S = { Defeated: 3n, Succeeded: 4n, Executed: 7n };
const FOR = 1;

describe("HumanPass governance (one person, one vote, quorum floor)", function () {
    let deployer, attestor, a, b, c, d, newAttestor;
    let pass, timelock, gov;

    async function mintTo(user, i) {
        const net = await ethers.provider.getNetwork();
        const n = ethers.id(`person-${i}`);
        const deadline = (await time.latest()) + 3600;
        const sig = await attestor.signTypedData(
            { name: "HumanPass", version: "1", chainId: net.chainId, verifyingContract: await pass.getAddress() },
            { Mint: [
                { name: "to", type: "address" }, { name: "nullifierHash", type: "bytes32" },
                { name: "nonce", type: "uint256" }, { name: "deadline", type: "uint256" },
            ] },
            { to: user.address, nullifierHash: n, nonce: 0, deadline }
        );
        await pass.mint(user.address, n, deadline, sig);
    }

    beforeEach(async function () {
        [deployer, attestor, a, b, c, d, newAttestor] = await ethers.getSigners();
        timelock = await (await ethers.getContractFactory("UtPTimelock")).deploy(60, [], [ethers.ZeroAddress], deployer.address);
        pass = await (await ethers.getContractFactory("HumanPass"))
            .deploy(await timelock.getAddress(), deployer.address, attestor.address, 50);
        gov = await (await ethers.getContractFactory("GovernancePlugin")).deploy(
            await pass.getAddress(), await timelock.getAddress(),
            { votingDelay: 1, votingPeriod: 10, proposalThreshold: 0, quorumPercent: 10, quorumFloor: 3, proposerGate: ethers.ZeroAddress },
            ethers.ZeroAddress, false
        );
        await timelock.grantRole(await timelock.PROPOSER_ROLE(), await gov.getAddress());
        await timelock.grantRole(await timelock.CANCELLER_ROLE(), await gov.getAddress());
        for (const [i, u] of [a, b, c, d].entries()) await mintTo(u, i);
        await mine(1);
    });

    function rotateProposal() {
        const data = pass.interface.encodeFunctionData("rotateAttestor", [newAttestor.address]);
        return { v: [0], cd: [data] };
    }

    async function run(voters, desc) {
        const p = rotateProposal();
        const t = [await pass.getAddress()];
        await gov.connect(a).propose(t, p.v, p.cd, desc);
        const id = await gov.hashProposal(t, p.v, p.cd, ethers.id(desc));
        await mine(2);
        for (const v of voters) await gov.connect(v).castVote(id, FOR);
        await mine(11);
        return { id, t, p };
    }

    it("each pass carries exactly one vote", async function () {
        expect(await pass.getVotes(a.address)).to.equal(1n);
        expect(await pass.getVotes(d.address)).to.equal(1n);
    });

    it("applies the absolute quorum floor over the 10% fraction", async function () {
        const block = (await ethers.provider.getBlockNumber()) - 1;
        expect(await gov.quorum(block)).to.equal(3n); // 10% of 4 passes = 0, floor = 3
    });

    it("two unanimous voters cannot pass a proposal below the floor", async function () {
        const { id } = await run([a, b], "Rotate attestor (2 votes)");
        expect(await gov.state(id)).to.equal(S.Defeated);
    });

    it("propose, vote, queue, execute with three passes", async function () {
        const desc = "Rotate attestor (3 votes)";
        const { id, t, p } = await run([a, b, c], desc);
        expect(await gov.state(id)).to.equal(S.Succeeded);
        await gov.queue(t, p.v, p.cd, ethers.id(desc));
        await time.increase(61);
        await gov.execute(t, p.v, p.cd, ethers.id(desc));
        expect(await gov.state(id)).to.equal(S.Executed);
        expect(await pass.attestor()).to.equal(newAttestor.address);
    });
});
