/**
 * Rehearse the "Uniting The People" DAO relaunch deployment (spec 2026-12-06, step A).
 *
 *   npx hardhat run scripts/deploy-relaunch.cjs --network hardhat
 *   npx hardhat run scripts/deploy-relaunch.cjs --network localhost
 *
 * Local networks only. The rewards distributor and the two vaults are step B contracts, so
 * local runs stand in three signer addresses for them. A testnet relaunch (step E) needs the
 * real step B addresses, the attestor key holder and the named stewards, and owner approval.
 */
const hre = require("hardhat");
const { verifyCore } = require("./lib/deploy-core.cjs");
const { deployRelaunch, verifyRelaunch } = require("./lib/deploy-relaunch.cjs");

const LOCAL = new Set(["hardhat", "localhost"]);
const STEWARD_TERM_SECONDS = 90 * 24 * 3600;

async function main() {
  const network = hre.network.name;
  if (!LOCAL.has(network)) {
    throw new Error(`Relaunch deploy is local-only until step B contracts exist (got "${network}").`);
  }
  const [deployer, attestor, rewards, contributorVault, liquidityVault, steward] = await hre.ethers.getSigners();
  const now = (await hre.ethers.provider.getBlock("latest")).timestamp;
  const log = (m) => console.log(m);

  log(`=== UTP relaunch rehearsal on ${network} ===`);
  const r = await deployRelaunch(hre.ethers, deployer, {
    attestor: attestor.address,
    rewardsDistributor: rewards.address,
    contributorVault: contributorVault.address,
    liquidityVault: liquidityVault.address,
    stewards: [steward.address],
    stewardExpiry: now + STEWARD_TERM_SECONDS,
    votingPeriod: 20,
    timelockMinDelay: 60,
  }, log);

  log("Verifying invariants");
  const n = (await verifyCore(r, deployer.address, log)) + (await verifyRelaunch(r, log));
  log(`All ${n} invariants hold.`);
  log("=== REHEARSAL OK ===");
}

main().catch((err) => {
  console.error(`=== REHEARSAL FAILED === ${err.message}`);
  process.exitCode = 1;
});
