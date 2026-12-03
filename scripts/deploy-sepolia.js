// Deploys DeviceTrail to the Sepolia testnet, assigns roles and verifies the source on Etherscan.
//
//   npm run deploy:sepolia
//
// Needs the Hardhat variables listed in hardhat.config.js. Roles are read from
// sepolia-roles.json (copy sepolia-roles.example.json and put in each partner's wallet address);
// if the file is missing, the contract is deployed with no roles and the admin can assign them later.
// The result goes to deployments/sepolia.json, which is meant to be committed so the website
// and teammates can find the live contract.

const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { ethers } = hre;

const Role = { Manufacturer: 1, Distributor: 2, Refurbisher: 3, Inspector: 4, Retailer: 5 };
const ROLES_FILE = path.join(__dirname, "..", "sepolia-roles.json");
const OUT_DIR = path.join(__dirname, "..", "deployments");
const CONFIRMATIONS = 5; // Etherscan needs a few blocks before it can see the bytecode.

// Checks the whole roles file before anything is deployed, so a typo never costs gas.
function readRoles() {
  if (!fs.existsSync(ROLES_FILE)) {
    console.log("No sepolia-roles.json: deploying with no roles (the admin can assign them later).");
    return [];
  }
  const entries = JSON.parse(fs.readFileSync(ROLES_FILE, "utf8"));
  const seen = new Set();
  return Object.entries(entries).map(([address, roleName]) => {
    if (!ethers.isAddress(address)) throw new Error(`sepolia-roles.json: "${address}" is not an address`);
    const checksummed = ethers.getAddress(address);
    if (checksummed === ethers.ZeroAddress) throw new Error("sepolia-roles.json: the zero address cannot hold a role");
    if (seen.has(checksummed)) throw new Error(`sepolia-roles.json: ${checksummed} is listed twice`);
    seen.add(checksummed);
    if (!Object.hasOwn(Role, roleName)) {
      throw new Error(`sepolia-roles.json: unknown role "${roleName}" for ${address} (use ${Object.keys(Role).join(", ")})`);
    }
    return { address: checksummed, role: roleName };
  });
}

function save(out) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, `${out.network}.json`), JSON.stringify(out, null, 2) + "\n");
}

async function main() {
  const { chainId } = await ethers.provider.getNetwork();
  const local = chainId === 31337n;
  const [deployer] = await ethers.getSigners();
  const roles = readRoles(); // checked before spending any gas

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`Network ${hre.network.name} (chain ${chainId}), deployer ${deployer.address}`);
  console.log(`Balance ${ethers.formatEther(balance)} ETH`);
  if (balance === 0n) throw new Error("The deployer has no ETH. Get Sepolia test ETH from a faucet first.");

  const trail = await (await ethers.getContractFactory("DeviceTrail")).deploy();
  const deployTx = trail.deploymentTransaction();
  console.log("Deploying, tx", deployTx.hash);
  const receipt = await deployTx.wait(local ? 1 : CONFIRMATIONS);
  const address = await trail.getAddress();
  console.log("DeviceTrail deployed to", address);

  // Saved straight away, so the address is kept even if a role assignment below fails.
  // The roles list only ever holds roles that were actually assigned.
  const out = {
    network: hre.network.name,
    chainId: Number(chainId),
    contract: address,
    admin: deployer.address,
    deployTx: deployTx.hash,
    blockNumber: receipt.blockNumber,
    deployedAt: new Date().toISOString(),
    roles: {},
  };
  if (!local) save(out);

  for (const { address: who, role } of roles) {
    await (await trail.assignRole(who, Role[role])).wait();
    out.roles[who] = role;
    if (!local) save(out);
    console.log(`  ${role.padEnd(12)} ${who}`);
  }
  if (!local) console.log(`Wrote deployments/${hre.network.name}.json`);

  if (local) {
    console.log("Local chain: skipping Etherscan verification.");
  } else if (!hre.config.etherscan.apiKey) {
    console.log("No ETHERSCAN_API_KEY set: skipping verification. Run `npm run verify:sepolia` later.");
  } else {
    await verify(address);
  }
  return out;
}

async function verify(address) {
  try {
    await hre.run("verify:verify", { address, constructorArguments: [] });
    console.log(`Verified: https://sepolia.etherscan.io/address/${address}#code`);
  } catch (e) {
    if (/already verified/i.test(e.message)) console.log("Already verified on Etherscan.");
    else console.error("Verification failed (the deploy itself succeeded):", e.message);
  }
}

module.exports = { deploySepolia: main, verify };

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
