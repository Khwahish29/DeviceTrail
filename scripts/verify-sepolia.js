// Verifies the contract in deployments/sepolia.json on Etherscan, for when the deploy ran
// without ETHERSCAN_API_KEY or Etherscan was not ready yet.
//
//   npm run verify:sepolia

const fs = require("fs");
const path = require("path");
const { verify } = require("./deploy-sepolia");

const file = path.join(__dirname, "..", "deployments", "sepolia.json");

async function main() {
  if (!fs.existsSync(file)) throw new Error("deployments/sepolia.json not found. Run `npm run deploy:sepolia` first.");
  const { contract } = JSON.parse(fs.readFileSync(file, "utf8"));
  await verify(contract);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
