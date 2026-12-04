require("@nomicfoundation/hardhat-toolbox");
const { vars } = require("hardhat/config");

// Sepolia secrets are Hardhat configuration variables, stored outside the repo (never in git):
//   npx hardhat vars set SEPOLIA_RPC_URL       e.g. an Alchemy or Infura Sepolia URL
//   npx hardhat vars set SEPOLIA_PRIVATE_KEY   the deployer (admin) account, holding Sepolia test ETH
//   npx hardhat vars set ETHERSCAN_API_KEY     from etherscan.io, used to verify the contract
// Without them the sepolia network is simply left out, so compiling and testing still work.
const networks = {
  localhost: { url: "http://127.0.0.1:8545" },
};
if (vars.has("SEPOLIA_RPC_URL") && vars.has("SEPOLIA_PRIVATE_KEY")) {
  networks.sepolia = {
    url: vars.get("SEPOLIA_RPC_URL"),
    accounts: [vars.get("SEPOLIA_PRIVATE_KEY")],
    chainId: 11155111,
  };
}

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  // The optimizer keeps the combined contract under the 24 KB deployment limit (Sepolia enforces it too).
  solidity: { version: "0.8.28", settings: { optimizer: { enabled: true, runs: 200 } } },
  networks,
  // Gas report: `npm run test:gas` runs the tests and writes a table of gas per function to gas-report.txt.
  gasReporter: {
    enabled: !!process.env.REPORT_GAS,
    outputFile: process.env.REPORT_GAS ? "gas-report.txt" : undefined,
    noColors: true,
    excludeContracts: ["AccessControlMock", "CustodyTransferMock", "InspectionReportsMock", "LifecycleStatusMock", "OwnershipMock", "ProductRegistrationMock", "RepairInspectionMock"],
  },
  etherscan: {
    apiKey: vars.get("ETHERSCAN_API_KEY", ""),
  },
  sourcify: { enabled: false },
};
