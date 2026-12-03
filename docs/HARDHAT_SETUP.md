# Hardhat setup

## What is in the project

| Path | Purpose |
|---|---|
| `contracts/` | Solidity sources: the interface, the roles module, the final contract and the modules |
| `contracts/mocks/` | Test-only contracts, never deployed |
| `scripts/deploy.js` | Deploys `DeviceTrail` and assigns the roles |
| `test/` | Hardhat tests (Mocha and Chai) |
| `docs/` | Documentation |
| `hardhat.config.js` | Compiler version and networks |
| `deployed.json` | Written by the deploy script, ignored by git |
| `artifacts/`, `cache/` | Compiler output, ignored by git |

## Configuration

- Solidity compiler 0.8.28. Contracts use `pragma solidity ^0.8.20`.
- The `hardhat-toolbox` plugin provides ethers v6, Chai matchers and the local test network.
- One extra network, `localhost`, points to `http://127.0.0.1:8545`. That is the chain started by `npm run node`.
- A `sepolia` network is added only when the `SEPOLIA_RPC_URL` and `SEPOLIA_PRIVATE_KEY` Hardhat variables are set. Secrets live in `npx hardhat vars`, never in the repo.

## npm scripts

| Command | What it does |
|---|---|
| `npm run compile` | Compiles every contract in `contracts/` |
| `npm test` | Runs all tests on Hardhat's in-memory network |
| `npm run node` | Starts a local chain with funded test accounts |
| `npm run deploy:local` | Deploys to that chain and writes `deployed.json` |
| `npm run deploy:sepolia` | Deploys to the Sepolia testnet and verifies on Etherscan (see [SEPOLIA_DEPLOYMENT.md](SEPOLIA_DEPLOYMENT.md)) |
| `npm run verify:sepolia` | Re-runs Etherscan verification for `deployments/sepolia.json` |

## First run

1. `npm install`
2. `npm run compile`
3. `npm test`

The first compile downloads the Solidity compiler, so it needs an internet connection.

## Git rules

`node_modules/`, `artifacts/`, `cache/`, `typechain-types/`, `coverage/`, `coverage.json`, `.env`, `deployed.json` and `package-lock.json` are ignored. Do not commit them.
