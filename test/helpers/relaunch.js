import hre from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
const { ethers } = hre;

export const e = (n) => ethers.parseEther(String(n));
export const DAY = 24 * 3600;

export async function mintPass(pass, attestor, user, label) {
    const net = await ethers.provider.getNetwork();
    const nullifierHash = ethers.id(label);
    const nonce = await pass.mintNonce(nullifierHash);
    const deadline = (await time.latest()) + 3600;
    const sig = await attestor.signTypedData(
        { name: "HumanPass", version: "1", chainId: net.chainId, verifyingContract: await pass.getAddress() },
        { Mint: [
            { name: "to", type: "address" }, { name: "nullifierHash", type: "bytes32" },
            { name: "nonce", type: "uint256" }, { name: "deadline", type: "uint256" },
        ] },
        { to: user.address, nullifierHash, nonce, deadline }
    );
    await pass.mint(user.address, nullifierHash, deadline, sig);
    return pass.passOfHolder(user.address);
}

export async function deploy(name, ...args) {
    const c = await (await ethers.getContractFactory(name)).deploy(...args);
    await c.waitForDeployment();
    return c;
}

const hashPair = (a, b) => ethers.keccak256(ethers.concat(BigInt(a) < BigInt(b) ? [a, b] : [b, a]));

const leafOf = (epoch, [passId, amount]) =>
    ethers.keccak256(ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(["uint256", "uint256", "uint256"], [epoch, passId, amount])
    ));

/** Sorted-pair Merkle tree matching OpenZeppelin MerkleProof. entries: [passId, amount][] */
export function rewardTree(epoch, entries) {
    const layers = [entries.map((entry) => leafOf(epoch, entry))];
    while (layers.at(-1).length > 1) {
        const prev = layers.at(-1);
        layers.push(prev.flatMap((node, i) => (i % 2 ? [] : [i + 1 < prev.length ? hashPair(node, prev[i + 1]) : node])));
    }
    const proof = (index) => {
        const out = [];
        for (let depth = 0, i = index; depth < layers.length - 1; depth++, i >>= 1) {
            if ((i ^ 1) < layers[depth].length) out.push(layers[depth][i ^ 1]);
        }
        return out;
    };
    return { root: layers.at(-1)[0], proof };
}
