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
  solidity: "0.8.28",
  networks,
  etherscan: {
    apiKey: vars.get("ETHERSCAN_API_KEY", ""),
  },
  sourcify: { enabled: false },
};
