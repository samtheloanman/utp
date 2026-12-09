const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const initialOwner = process.env.VOTE_ANCHOR_OWNER || deployer.address;

  console.log("Deploying VoteAnchor...");
  console.log("  deployer:", deployer.address);
  console.log("  owner:   ", initialOwner);

  const VoteAnchor = await hre.ethers.getContractFactory("VoteAnchor");
  const voteAnchor = await VoteAnchor.deploy(initialOwner);
  await voteAnchor.waitForDeployment();

  const address = await voteAnchor.getAddress();
  console.log("VoteAnchor deployed to:", address);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
