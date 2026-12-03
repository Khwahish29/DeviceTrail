// Verifies the contract in deployments/sepolia.json on Etherscan, for when the deploy ran
// without ETHERSCAN_API_KEY or Etherscan was not ready yet.
//
//   npm run verify:sepolia

const fs = require("fs");
const path = require("path");
const { verify } = require("./deploy-sepolia");

const FILE = path.join(__dirname, "..", "deployments", "sepolia.json");

async function verifyFromFile(file = FILE) {
  if (!fs.existsSync(file)) throw new Error("deployments/sepolia.json not found. Run `npm run deploy:sepolia` first.");
  const { contract } = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!contract) throw new Error(`${path.basename(file)} has no contract address.`);
  await verify(contract);
}

module.exports = { verifyFromFile };

if (require.main === module) {
  verifyFromFile().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
