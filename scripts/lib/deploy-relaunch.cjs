/**
 * "Uniting The People" DAO relaunch deployment (spec 2026-12-06, step A), shared by
 * scripts/deploy-relaunch.cjs and the test suite so tests exercise the wiring that ships.
 *
 * Deploys: DAO, UtPTimelock, HumanPass, ProposerGate, GovernancePlugin (votes = HumanPass),
 * Treasury, PluginRegistry, AppConfig, UTPGenesisToken.
 * The rewards distributor, contributor vault and liquidity vault are step B contracts: their
 * addresses are required parameters here and are never defaulted.
 * Permission state is the same as the governance core (see deploy-core.cjs, wireCore).
 */
const { wireCore, ZERO } = require("./deploy-core.cjs");

const REQUIRED = ["attestor", "rewardsDistributor", "contributorVault", "liquidityVault", "stewardExpiry"];

function requireParams(p) {
  const missing = REQUIRED.filter((k) => !p[k] || p[k] === ZERO);
  if (missing.length) throw new Error(`deployRelaunch: missing required params: ${missing.join(", ")}`);
  if (!p.stewards.length) throw new Error("deployRelaunch: at least one steward is required, otherwise nobody can propose");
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
  const token = await deploy("UTPGenesisToken", [
    tlAddr, p.rewardsDistributor, deployed.Treasury, p.contributorVault, p.liquidityVault,
  ]);

  await wireCore({ dao, timelock, governance, registry }, deployer, p.guardian, send, logger);

  return {
    addresses: deployed,
    params: p,
    contracts: { dao, timelock, pass, gate, governance, treasury, registry, appConfig, token },
  };
}

/** Relaunch-specific invariants, on top of verifyCore. Throws on any violation. */
async function verifyRelaunch(r, logger) {
  const { timelock, pass, gate, governance, token } = r.contracts;
  const a = r.addresses;
  const same = (x, y) => x.toLowerCase() === y.toLowerCase();
  const checks = [
    ["governor counts HumanPass votes", same(await governance.token(), a.HumanPass)],
    ["governor uses the proposer gate", same(await governance.proposerGate(), a.ProposerGate)],
    ["quorum floor set", (await governance.quorumFloor()) === BigInt(r.params.quorumFloor)],
    ["hybrid PQ mode off", (await governance.requireHybridAuth()) === false],
    ["pass revoke/rotate owned by timelock", same(await pass.timelock(), a.UtPTimelock)],
    ["gate owned by timelock", same(await gate.timelock(), a.UtPTimelock)],
    ["token unlock owned by timelock", same(await token.timelock(), await timelock.getAddress())],
    ["token transfers locked", (await token.transfersUnlocked()) === false],
    ["token supply is 1B", (await token.totalSupply()) === (await token.TOTAL_SUPPLY())],
    ["treasury bucket funded", (await token.balanceOf(a.Treasury)) === (await token.TREASURY_BUCKET())],
    ["rewards bucket funded", (await token.balanceOf(r.params.rewardsDistributor)) === (await token.REWARDS_BUCKET())],
  ];
  const failed = checks.filter(([, ok]) => !ok);
  for (const [label, ok] of checks) if (logger) logger(`  ${ok ? "✔" : "✘"} ${label}`);
  if (failed.length) throw new Error(`${failed.length} relaunch invariant(s) failed: ${failed.map(([l]) => l).join("; ")}`);
  return checks.length;
}

module.exports = { deployRelaunch, verifyRelaunch };
