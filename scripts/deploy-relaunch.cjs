/**
 * Rehearse the "Uniting The People" DAO relaunch deployment (spec 2026-12-06, steps A and B).
 *
 *   npx hardhat run scripts/deploy-relaunch.cjs --network hardhat
 *   npx hardhat run scripts/deploy-relaunch.cjs --network localhost
 *
 * Local networks only. A testnet relaunch (step E) needs the attestor key holder, the root
 * poster, a guardian, the per-claim maximum, the named stewards and owner approval.
 */
const hre = require("hardhat");
const { verifyCore } = require("./lib/deploy-core.cjs");
const { deployRelaunch, verifyRelaunch } = require("./lib/deploy-relaunch.cjs");

const LOCAL = new Set(["hardhat", "localhost"]);
const STEWARD_TERM_SECONDS = 90 * 24 * 3600;

async function main() {
  const network = hre.network.name;
  if (!LOCAL.has(network)) {
    throw new Error(`Relaunch deploy is local-only until step E (got "${network}").`);
  }
  const [deployer, attestor, rootPoster, guardian, steward] = await hre.ethers.getSigners();
  const now = (await hre.ethers.provider.getBlock("latest")).timestamp;
  const log = (m) => console.log(m);

  log(`=== UTP relaunch rehearsal on ${network} ===`);
  const r = await deployRelaunch(hre.ethers, deployer, {
    attestor: attestor.address,
    rootPoster: rootPoster.address,
    guardian: guardian.address,
    maxPerClaim: hre.ethers.parseEther("1000"), // rehearsal value; the real one is an owner decision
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
