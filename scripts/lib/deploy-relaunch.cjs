/**
 * "Uniting The People" DAO relaunch deployment (spec 2026-12-06, steps A and B), shared by
 * scripts/deploy-relaunch.cjs and the test suite so tests exercise the wiring that ships.
 *
 * Deploys: DAO, UtPTimelock, HumanPass, ProposerGate, GovernancePlugin (votes = HumanPass),
 * Treasury, PluginRegistry, AppConfig, RewardsDistributor, ContributorVault, LiquidityVault,
 * UTPGenesisToken. The buckets deploy before the token and are then bound to it once (3.4).
 * The reputation source of the ProposerGate stays unset until a DAO proposal sets it.
 * Permission state is the same as the governance core (see deploy-core.cjs, wireCore).
 */
const { wireCore, ZERO } = require("./deploy-core.cjs");

const STEWARD_TERM_SECONDS = 90 * 24 * 3600;
const DEPLOY_GAS = 13_600_000n; // measured on the local rehearsal
const MAX_UINT32 = 2 ** 32 - 1;
const REQUIRED = ["attestor", "rootPoster", "maxPerClaim", "stewardExpiry"];

/** Balance the deployer needs: the measured gas plus half again. */
function requiredBalance(gasPrice) {
  if (!gasPrice) throw new Error("RPC returned no gas price, so the deploy cost cannot be checked");
  return (DEPLOY_GAS * gasPrice * 3n) / 2n;
}

function requireParams(p) {
  const missing = REQUIRED.filter((k) => !p[k] || p[k] === ZERO);
  if (missing.length) throw new Error(`deployRelaunch: missing required params: ${missing.join(", ")}`);
  if (!p.stewards.length) throw new Error("deployRelaunch: at least one steward is required, otherwise nobody can propose");
}

/** Deploys the three bucket contracts and the token, then binds each bucket to the token. */
async function deployBuckets({ deploy, send }, p, addresses) {
  const tlAddr = addresses.UtPTimelock;
  const distributor = await deploy("RewardsDistributor", [
    tlAddr, p.guardian, p.rootPoster, addresses.HumanPass, p.maxPerClaim,
  ]);
  const contributorVault = await deploy("ContributorVault", [tlAddr]);
  const liquidityVault = await deploy("LiquidityVault", [tlAddr]);
  const token = await deploy("UTPGenesisToken", [
    tlAddr, addresses.RewardsDistributor, addresses.Treasury,
    addresses.ContributorVault, addresses.LiquidityVault,
  ]);
  const buckets = { distributor, contributorVault, liquidityVault };
  for (const [label, bucket] of Object.entries(buckets)) {
    await send(`${label}: set token`, bucket.setToken(addresses.UTPGenesisToken));
  }
  return { ...buckets, token };
}

async function deployRelaunch(ethers, deployer, params, logger) {
  const p = {
    votingDelay: 1,
    votingPeriod: 2880,
    quorumPercent: 10,
    quorumFloor: 3n,
    timelockMinDelay: 3600,
    guardian: ZERO,
    dailyMintLimit: 25,
    minReputation: ethers.parseEther("3.5"),
    stewards: [],
    ...params,
  };
  requireParams(p);

  const log = (m) => logger && logger(m);
  const deployed = {};
  const deploy = async (name, args) => {
    const c = await (await ethers.getContractFactory(name, deployer)).deploy(...args);
    await c.waitForDeployment();
    deployed[name] = await c.getAddress();
    log(`  ${name.padEnd(17)} ${deployed[name]}`);
    return c;
  };
  const send = async (label, txPromise) => {
    const rcpt = await (await txPromise).wait();
    log(`  ✔ ${label}  (gas ${rcpt.gasUsed})`);
    return rcpt;
  };

  log("Deploying relaunch contracts");
  const dao = await deploy("DAO", []);
  const daoAddr = deployed.DAO;
  // admin = deployer only during setup; renounced in wireCore
  const timelock = await deploy("UtPTimelock", [p.timelockMinDelay, [], [ZERO], deployer.address]);
  const tlAddr = deployed.UtPTimelock;
  const pass = await deploy("HumanPass", [tlAddr, p.guardian, p.attestor, p.dailyMintLimit]);
  const gate = await deploy("ProposerGate", [tlAddr, deployed.HumanPass, p.minReputation, p.stewards, p.stewardExpiry]);
  const governance = await deploy("GovernancePlugin", [
    deployed.HumanPass,
    tlAddr,
    {
      votingDelay: p.votingDelay,
      votingPeriod: p.votingPeriod,
      proposalThreshold: 0n,
      quorumPercent: p.quorumPercent,
      quorumFloor: p.quorumFloor,
      proposerGate: deployed.ProposerGate,
    },
    ZERO,
    false,
  ]);
  const treasury = await deploy("Treasury", [daoAddr]);
  const registry = await deploy("PluginRegistry", [daoAddr]);
  const appConfig = await deploy("AppConfig", [tlAddr]);
  const buckets = await deployBuckets({ deploy, send }, p, deployed);

  await wireCore({ dao, timelock, governance, registry }, deployer, p.guardian, send, logger);

  return {
    addresses: deployed,
    params: p,
    contracts: { dao, timelock, pass, gate, governance, treasury, registry, appConfig, ...buckets },
  };
}

/** Relaunch-specific invariants, on top of verifyCore. Throws on any violation. */
async function bucketChecks(r) {
  const { token, distributor, contributorVault, liquidityVault } = r.contracts;
  const a = r.addresses;
  const same = (x, y) => x.toLowerCase() === y.toLowerCase();
  const checks = [];
  for (const [label, bucket, share] of [
    ["rewards", distributor, "REWARDS_BUCKET"],
    ["contributor", contributorVault, "CONTRIBUTOR_BUCKET"],
    ["liquidity", liquidityVault, "LIQUIDITY_BUCKET"],
  ]) {
    checks.push(
      [`${label} bucket funded`, (await token.balanceOf(await bucket.getAddress())) === (await token[share]())],
      [`${label} bucket bound to the token`, same(await bucket.token(), a.UTPGenesisToken)],
      [`${label} bucket owned by timelock`, same(await bucket.timelock(), a.UtPTimelock)],
    );
  }
  checks.push(
    ["rewards claims need a HumanPass", same(await distributor.pass(), a.HumanPass)],
    ["rewards root poster set", same(await distributor.poster(), r.params.rootPoster)],
    ["rewards guardian set", same(await distributor.guardian(), r.params.guardian)],
    ["rewards per-claim maximum set", (await distributor.maxPerClaim()) === BigInt(r.params.maxPerClaim)],
  );
  return checks;
}

async function verifyRelaunch(r, logger) {
  const { timelock, pass, gate, governance, token } = r.contracts;
  const expiries = await Promise.all(r.params.stewards.map((s) => gate.stewardUntil(s)));
  const a = r.addresses;
  const same = (x, y) => x.toLowerCase() === y.toLowerCase();
  const checks = [
    ["governor counts HumanPass votes", same(await governance.token(), a.HumanPass)],
    ["governor uses the proposer gate", same(await governance.proposerGate(), a.ProposerGate)],
    ["quorum floor set", (await governance.quorumFloor()) === BigInt(r.params.quorumFloor)],
    ["hybrid PQ mode off", (await governance.requireHybridAuth()) === false],
    ["pass attestor set", same(await pass.attestor(), r.params.attestor)],
    ["pass guardian set", same(await pass.guardian(), r.params.guardian)],
    ["every steward has the requested expiry", expiries.every((t) => t === BigInt(r.params.stewardExpiry))],
    ["pass revoke/rotate owned by timelock", same(await pass.timelock(), a.UtPTimelock)],
    ["gate owned by timelock", same(await gate.timelock(), a.UtPTimelock)],
    ["token unlock owned by timelock", same(await token.timelock(), await timelock.getAddress())],
    ["token transfers locked", (await token.transfersUnlocked()) === false],
    ["token supply is 1B", (await token.totalSupply()) === (await token.TOTAL_SUPPLY())],
    ["treasury bucket funded", (await token.balanceOf(a.Treasury)) === (await token.TREASURY_BUCKET())],
    ...(await bucketChecks(r)),
  ];
  const failed = checks.filter(([, ok]) => !ok);
  for (const [label, ok] of checks) if (logger) logger(`  ${ok ? "✔" : "✘"} ${label}`);
  if (failed.length) throw new Error(`${failed.length} relaunch invariant(s) failed: ${failed.map(([l]) => l).join("; ")}`);
  return checks.length;
}

/**
 * Rootstock testnet parameters from the environment. Every role is an owner decision, so
 * nothing defaults, and no operational role may share a key with another or with the deployer.
 */
function testnetParams(ethers, env, deployerAddress, now) {
  const read = (name) => {
    const raw = (env[name] || "").trim();
    if (!raw) throw new Error(`Missing ${name}`);
    return raw;
  };
  const address = (name, raw = read(name)) => {
    if (!ethers.isAddress(raw) || raw === ZERO) throw new Error(`${name} is not a valid address: "${raw}"`);
    return ethers.getAddress(raw);
  };
  const attestor = address("HUMANPASS_ATTESTOR_ADDRESS");
  const rootPoster = address("ROOT_POSTER_ADDRESS");
  const guardian = address("GUARDIAN_ADDRESS");
  const roles = [ethers.getAddress(deployerAddress), attestor, rootPoster, guardian];
  if (new Set(roles).size !== roles.length) {
    throw new Error("Deployer, attestor, root poster and guardian must be four different accounts");
  }
  const maxPerClaim = ethers.parseEther(read("MAX_PER_CLAIM_UTP"));
  if (maxPerClaim <= 0n) throw new Error("MAX_PER_CLAIM_UTP must be more than zero");
  const votingPeriod = Number(env.RSK_TESTNET_VOTING_PERIOD || 2880);
  if (!Number.isInteger(votingPeriod) || votingPeriod < 1 || votingPeriod > MAX_UINT32) {
    throw new Error("RSK_TESTNET_VOTING_PERIOD must be a whole number of blocks, at least 1");
  }
  const stewards = read("STEWARD_ADDRESSES").split(",").map((s) => address("STEWARD_ADDRESSES", s.trim()));
  return {
    attestor,
    rootPoster,
    guardian,
    stewards,
    stewardExpiry: now + STEWARD_TERM_SECONDS,
    maxPerClaim,
    votingPeriod,
  };
}

module.exports = { deployRelaunch, verifyRelaunch, testnetParams, requiredBalance, STEWARD_TERM_SECONDS };
