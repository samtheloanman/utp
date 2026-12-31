/**
 * Deploy the "Uniting The People" DAO relaunch (spec 2026-12-06, steps A, B and E).
 *
 *   npx hardhat run scripts/deploy-relaunch.cjs --network hardhat     # rehearsal
 *   npx hardhat run scripts/deploy-relaunch.cjs --network localhost   # rehearsal
 *   npx hardhat run scripts/deploy-relaunch.cjs --network rskTestnet  # needs owner approval
 *
 * Testnet needs DEPLOYER_PRIVATE_KEY and the variables read by testnetParams. It writes
 * deployments/rskTestnet-relaunch.json; the first DAO stays recorded in rskTestnet.json.
 * Mainnet is refused until the external audit (step G).
 */
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { verifyCore } = require("./lib/deploy-core.cjs");
const { deployRelaunch, verifyRelaunch, testnetParams, STEWARD_TERM_SECONDS } = require("./lib/deploy-relaunch.cjs");

const LOCAL = new Set(["hardhat", "localhost"]);
const TESTNET = "rskTestnet";
const TESTNET_CHAIN_ID = 31n;
const DEPLOY_GAS = 13_600_000n; // measured on the local rehearsal
const OUT_FILE = path.join(__dirname, "..", "deployments", "rskTestnet-relaunch.json");

async function rehearsalParams(now) {
  const [, attestor, rootPoster, guardian, steward] = await hre.ethers.getSigners();
  return {
    attestor: attestor.address,
    rootPoster: rootPoster.address,
    guardian: guardian.address,
    maxPerClaim: hre.ethers.parseEther("1000"),
    stewards: [steward.address],
    stewardExpiry: now + STEWARD_TERM_SECONDS,
    votingPeriod: 20,
    timelockMinDelay: 60,
  };
}

/** Fails before the first transaction if the chain is wrong or gas could run out midway. */
async function preflight(deployer) {
  const { provider } = hre.ethers;
  const { chainId } = await provider.getNetwork();
  if (chainId !== TESTNET_CHAIN_ID) throw new Error(`Expected chain ${TESTNET_CHAIN_ID}, RPC reports ${chainId}`);
  const balance = await provider.getBalance(deployer.address);
  const { gasPrice } = await provider.getFeeData();
  const needed = (DEPLOY_GAS * gasPrice * 3n) / 2n;
  if (balance < needed) {
    throw new Error(`Deployer holds ${hre.ethers.formatEther(balance)} tRBTC, needs ${hre.ethers.formatEther(needed)}`);
  }
}

async function main() {
  const network = hre.network.name;
  if (!LOCAL.has(network) && network !== TESTNET) {
    throw new Error(`Relaunch deploy supports local networks and ${TESTNET} only (got "${network}").`);
  }
  const [deployer] = await hre.ethers.getSigners();
  if (!deployer) throw new Error("No deployer account. Set DEPLOYER_PRIVATE_KEY.");
  const now = (await hre.ethers.provider.getBlock("latest")).timestamp;
  const log = (m) => console.log(m);

  log(`=== UTP relaunch on ${network} ===`);
  let params;
  if (network === TESTNET) {
    params = testnetParams(hre.ethers, process.env, deployer.address, now);
    await preflight(deployer);
  } else {
    params = await rehearsalParams(now);
  }
  const r = await deployRelaunch(hre.ethers, deployer, params, log);

  if (network === TESTNET) {
    // Recorded before verification, so a failed check never loses the addresses.
    const record = {
      network,
      chainId: Number(TESTNET_CHAIN_ID),
      deployer: deployer.address,
      deployedAt: new Date().toISOString(),
      blockNumber: await hre.ethers.provider.getBlockNumber(),
      params: r.params,
      contracts: r.addresses,
    };
    const json = JSON.stringify(record, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2);
    fs.writeFileSync(OUT_FILE, `${json}\n`);
    log(`Wrote ${path.relative(process.cwd(), OUT_FILE)}`);
  }

  log("Verifying invariants");
  const n = (await verifyCore(r, deployer.address, log)) + (await verifyRelaunch(r, log));
  log(`All ${n} invariants hold.`);
  log("=== RELAUNCH OK ===");
}

main().catch((err) => {
  console.error(`=== RELAUNCH FAILED === ${err.message}`);
  process.exitCode = 1;
});
