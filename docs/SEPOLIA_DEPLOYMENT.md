# Deploying to Sepolia and verifying on Etherscan

This puts `DeviceTrail` on the public Sepolia testnet so the website can use a real link instead of a local node. For local development, see [DEPLOYMENT.md](DEPLOYMENT.md).

## What you need first

| Item | Where to get it |
|---|---|
| A wallet account to be the **admin** | MetaMask: create a new account used only for this project. Never use a wallet that holds real funds. |
| Sepolia test ETH on that account | A Sepolia faucet (Alchemy, Infura or Google Cloud). About 0.05 ETH is plenty. |
| A Sepolia RPC URL | Free Alchemy or Infura account → create an app on Ethereum Sepolia → copy the HTTPS URL. |
| An Etherscan API key | Free account on etherscan.io → API Keys. |
| Each partner's wallet address | Ask each teammate for the address that should hold their role. |

## 1. Store the secrets (once per machine)

The secrets are Hardhat configuration variables. They are saved in your user folder, not in the project, so they can never be committed.

```bash
npx hardhat vars set SEPOLIA_RPC_URL
npx hardhat vars set SEPOLIA_PRIVATE_KEY
npx hardhat vars set ETHERSCAN_API_KEY
```

Each command asks for the value. For the private key, export it from MetaMask (Account details → Show private key). `npx hardhat vars list` shows which variables are set without printing them.

Until `SEPOLIA_RPC_URL` and `SEPOLIA_PRIVATE_KEY` are set, the `sepolia` network does not exist in the config. Compiling and `npm test` work without them.

## 2. List who gets which role

```bash
cp sepolia-roles.example.json sepolia-roles.json
```

Edit `sepolia-roles.json`: one line per wallet address, with the role name `Manufacturer`, `Distributor`, `Refurbisher`, `Inspector` or `Retailer`. The file is ignored by git. If it is missing, the contract is deployed with no roles and the admin can assign them later with `assignRole`.

## 3. Deploy

```bash
npm test                 # make sure everything passes first
npm run deploy:sepolia
```

The script:

1. Checks `sepolia-roles.json`, prints the deployer address and balance, and stops before spending gas if either is wrong.
2. Deploys `DeviceTrail`. The deployer becomes the admin.
3. Waits 5 blocks so Etherscan can see the contract.
4. Writes `deployments/sepolia.json` with the contract address, admin, deploy transaction and block.
5. Assigns every role in `sepolia-roles.json`, adding each one to `deployments/sepolia.json` as it succeeds.
6. Verifies the source code on Etherscan and prints the link.

A deploy takes about a minute. Every run creates a **new** contract, so run it once and share the address.

## 4. Verification

If verification fails (Etherscan busy, key not set yet), the contract is still deployed. Retry with:

```bash
npm run verify:sepolia
```

When it works, `https://sepolia.etherscan.io/address/<contract>#code` shows the source with a green check, and anyone can call the read functions from the **Read Contract** tab.

## 5. After deploying

- Commit `deployments/sepolia.json`. It holds only public information and is how the website and teammates find the live contract.
- Send the contract address to whoever is connecting the website, so they can point the site at Sepolia.
- Keep the admin wallet safe: it is the only account that can assign or revoke roles and pause the contract.

## Tests for the deploy scripts

`test/deploySepolia.test.js` runs both scripts on Hardhat's in-memory network as part of `npm test`. It uses temporary files only, so your real `sepolia-roles.json` and `deployments/` are never touched, and Etherscan is never called.

| Test | What it checks |
|---|---|
| rejects a bad address, unknown role (including `toString`), zero address, duplicate address, invalid JSON | the deploy stops with a clear message, no block is mined and no deployment file is written |
| readRoles | addresses come back checksummed; a missing file means no roles |
| deploys, assigns every role and records them | the contract reports each role, and the deployer is admin |
| writes the deployment file | address, transaction, chain and assigned roles are saved |
| deploys with no roles file | no roles assigned |
| local chain | no deployment file unless asked, and no Etherscan call |
| verify / verify:sepolia | the right address is sent to Etherscan, "already verified" counts as success, a missing or empty deployment file gives a clear error |

## Emergency pause on Sepolia

From Etherscan's **Write Contract** tab, connect the admin wallet and call `pause()`. Reads keep working and every write stops until `unpause()`. See [ACCESS_CONTROL.md](ACCESS_CONTROL.md#the-emergency-pause).

## Common problems

| Problem | Fix |
|---|---|
| `HH100: Network sepolia doesn't exist` | `SEPOLIA_RPC_URL` or `SEPOLIA_PRIVATE_KEY` is not set. Run `npx hardhat vars list`. |
| `The deployer has no ETH` | Get Sepolia test ETH from a faucet for the address the script printed. |
| `insufficient funds for intrinsic transaction cost` | Balance too low for the deploy plus role transactions. Get more test ETH. |
| `sepolia-roles.json: "..." is not an address`, `unknown role`, `listed twice` or `zero address` | The roles file is checked before deploying, so nothing was deployed and no gas was spent. Fix that line and run again. |
| A role assignment failed halfway | The contract is deployed and `deployments/sepolia.json` already holds its address and the roles assigned so far. Assign the rest with `assignRole` from Etherscan's **Write Contract** tab; do not deploy again. |
| Verification says `does not have bytecode` | Etherscan is not caught up yet. Wait a minute and run `npm run verify:sepolia`. |
| Verification says `Invalid API Key` | Re-set `ETHERSCAN_API_KEY`. Use a key from etherscan.io (it works for Sepolia too). |
