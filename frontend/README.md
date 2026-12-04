# DeviceTrail frontend

React + Vite + ethers v6. Pages:

- **Home** (`#/`): check a device by ID, with a sample report that shows what a real one contains.
- **Device report** (`#/device/<id>`): status, journey, who holds it, repairs, inspections (with an automatic check of report files stored on IPFS), a check for an inspection report file, and the full history. Works without a wallet. Print or save as PDF from the page.
- **For partners** (`#/partners`): the partner dashboard. Sign in with a wallet and act on a device for your role (register, hand over, update its stage, log repairs, certify inspections, sell, transfer ownership). See "Partner dashboard" below.
- **Live demo** (`#/demo`): walks one laptop through the whole workflow for a presentation. Local network only. See "Live demo" below.

## Run

From the repo root:

1. Start the local chain (keep it running): `npm run node`
2. In a second terminal, deploy: `npm run deploy:local`
3. With no `.env` file the site uses the local node and the address from the first deploy on a freshly started node. If you restarted the node or deployed more than once, put the address that `npm run deploy:local` printed (also in `deployed.json`) in `frontend/.env.local` as `VITE_CONTRACT_ADDRESS=0x…`, then restart `npm run dev`. All settings are listed in "Settings" below.
4. Optional, to see a full history right away: `npx hardhat run scripts/demo-lifecycle.js --network localhost` registers `LAPTOP-SN-001` and takes it from registration to sale and a resale. Start an IPFS node first (`ipfs daemon`, see `docs/IPFS_REPORTS.md`) so its inspection report is stored on IPFS and the report page can verify it.
5. Start the app:

```bash
cd frontend
npm install
npm run dev
```

Open the URL Vite prints. The default is http://localhost:5173, but Vite picks another port if that one is busy, so check what it prints.

To use the partner dashboard, set up MetaMask as described in "Partner dashboard" below.

## Settings

All settings are Vite env vars, read in `src/config.js`. Put them in `frontend/.env.local` locally, or in the host's environment variables (Vercel). `frontend/.env.example` lists them with Sepolia example values. Every default is the local setup, so local development needs no `.env`. Vite builds these into the site, so restart `npm run dev` or rebuild after changing one. Only public values belong here: anything in a `VITE_` variable is visible to everyone who opens the site.

| Variable | Default | Meaning |
|---|---|---|
| `VITE_CONTRACT_ADDRESS` | `0x5FbDB2315678afecb367f032d93F642f64180aa3` | The DeviceTrail contract. A value that isn't an address shows the "Setup needed" banner. |
| `VITE_CHAIN_ID` | `31337` | Network the contract is on (`11155111` for Sepolia). The wallet is asked to switch to it. |
| `VITE_NETWORK_NAME` | `Local test network` (`Sepolia test network` when the chain id is Sepolia's) | Shown to partners and in Technical details. |
| `VITE_RPC_URL` | `http://127.0.0.1:8545`, or the page's own host on port 8545 when opened over Wi-Fi | Where reports are read from, without a wallet. |
| `VITE_DEPLOY_BLOCK` | `0` | Block the contract was deployed in. History is read from this block on, because public RPC endpoints refuse very large block ranges. If an endpoint still refuses, the site searches in smaller chunks. |
| `VITE_ENABLE_DEMO` | `true` on chain 31337, otherwise `false` | Shows the "Live demo" link and page. |
| `VITE_IPFS_GATEWAY` | `http://127.0.0.1:8080` | Gateway for opening inspection report files. |
| `VITE_IPFS_API_URL` | `http://127.0.0.1:5001` (uploads on only for the local network) | IPFS node the inspector's browser adds report files to. Leave unset on a hosted site. |

## Partner dashboard

Open **For partners** (`#/partners`) and sign in with MetaMask. The page says which role the account has. Enter a device ID under **Device** and select **Look up** to see its model, current stage, who holds it (shown as a type of company, or "You") and, after a sale, its owner. Below that, the page shows only the actions your role has, each with its own form. An action that the device's current state doesn't allow is greyed out, with a one-line reason such as "You don't hold this device right now." After each action the device details refresh, and a "View the report" link opens the buyer's report.

| Role | Actions |
|---|---|
| Manufacturer | Register a new device · Hand over device · Mark as shipped (Registered → In transit) |
| Distributor | Hand over device · Mark as shipped, if the device is still Registered |
| Refurbisher | Hand over device · Start refurbishing (In transit → Being refurbished) · Log a repair · Mark inspected (needs a certified inspection) |
| Inspector | Certify inspection (needs no custody; the device must be Being refurbished) |
| Retailer | Hand over device · List for sale (Inspected → Available for sale) · Sell to a buyer · Mark sold |
| Device owner (any account, usually a buyer with no role) | Transfer ownership |

- **Hand over device** checks the recipient's address as you type, shows their role ("This account is a Refurbisher") and won't submit to an account with no role, because the contract refuses that.
- **Stages** move one at a time, only by the role the contract allows, and only by the account holding the device (`contracts/LifecycleStatus.sol`).
- **Certify inspection**: the inspector chooses the report file, and the browser computes its SHA-256, the same fingerprint as `docs/REPAIR_INSPECTION.md`. Only the fingerprint is stored on-chain. On the local network the page also tries to add the file to a local IPFS node and calls `certifyInspectionWithReport`. Without an IPFS node it certifies by fingerprint only and says so. On a hosted site the inspector can paste a CID from `npm run ipfs:add` instead (see `docs/IPFS_REPORTS.md`).
- **Sell to a buyer** marks the device Sold and records the buyer as owner in one step. **Mark sold** is only for a sale whose buyer isn't known yet; the buyer can still be recorded afterwards with Sell to a buyer (`contracts/Ownership.sol`).
- Every contract refusal is shown as a plain sentence. Unknown errors show a general message, and the raw reason goes to **Technical details** in the footer.

### Test it locally

1. `npm run node`, `npm run deploy:local` (repo root), then `npm run dev` in `frontend/`.
2. In MetaMask, add a network with RPC URL `http://127.0.0.1:8545` and chain id `31337` (or sign in and use **Switch network**, which adds it).
3. Import test accounts 1 to 5 from the `npm run node` output with their private keys. As `scripts/deploy.js` assigns them (`docs/DEPLOYMENT.md`): account 1 Manufacturer, 2 Distributor, 3 Refurbisher, 4 Inspector, 5 Retailer. To act as a buyer, also import account 7, which has no role. These keys are Hardhat's public test keys: never use them on a real network.
4. Walk one device through: as the Manufacturer, register it, mark it as shipped and hand it to account 2. As the Distributor, hand it to account 3. As the Refurbisher, start refurbishing and log a repair. As the Inspector, certify a report file. As the Refurbisher, mark it inspected and hand it to account 5. As the Retailer, list it for sale and sell it to account 7. As account 7, transfer ownership to someone else. Switching account in MetaMask refreshes the page's role.

## Deploy to Vercel

The site is static and uses hash routing (`#/device/…`, `#/partners`). QR links (`/?productId=…`) open the root page. So Vercel needs no rewrites and no `vercel.json`.

1. In Vercel, **Add New → Project** and import the GitHub repository.
2. **Root Directory**: `frontend`. **Framework preset**: Vite. **Build command**: `npm run build`. **Output directory**: `dist`.
3. Under **Environment Variables**, add the `VITE_*` variables from `frontend/.env.example`, using the Sepolia contract address and deploy block from the teammate who deployed the contract: `VITE_CONTRACT_ADDRESS`, `VITE_CHAIN_ID=11155111`, `VITE_NETWORK_NAME`, `VITE_RPC_URL` (for example `https://ethereum-sepolia-rpc.publicnode.com`), `VITE_DEPLOY_BLOCK`, `VITE_ENABLE_DEMO=false` and `VITE_IPFS_GATEWAY` (for example `https://ipfs.io`). Never add a private key, mnemonic or API key.
4. Deploy. The values are built into the site, so **redeploy after changing any env var** (Deployments → ⋯ → Redeploy).
5. Check **Technical details** in the footer: it should show the Sepolia network, chain id 11155111, the contract address with an Etherscan link, and the RPC URL.

Who needs what on the hosted site:

- **Buyers** need no wallet: reports are read through the public RPC URL. QR codes made on the hosted site link to the hosted site, because links use the page's own address.
- **Partners** need MetaMask on Sepolia (the **Switch network** button switches or adds it). Their account needs a role assigned by the contract's admin, and a little SepoliaETH from a faucet to pay gas.
- The **live demo** is hidden, and `#/demo` explains that it runs only on the local test network: it signs with Hardhat's test accounts, which don't exist on Sepolia.

## Live demo

Open `#/demo` (the "Live demo" link in the top bar; shown only when `VITE_ENABLE_DEMO` is on, which is the default on the local network). It walks one laptop from the factory to a buyer in 11 steps. Each step shows which company does it and which contract function it calls, and "Run as ..." sends it as that company's account. The buyer's report on the right updates after every step.

- **No wallet needed.** The local test chain's accounts can sign for themselves, so the page sends each call as the right account (Manufacturer, Distributor, Refurbisher, Inspector, Retailer). This only works on the local `npm run node` chain after `npm run deploy:local`; the page says so if the setup is missing.
- **Try to break the rules** has buttons that attempt forbidden actions (same ID twice, an outsider taking the device, a wrong-role repair, skipping a stage, certifying without an inspection, reusing a report). The contract refuses each one and the log shows its message.
- **Report files.** After the inspection step, download the genuine report and an edited copy, then use them in the report's "Check a report" box to show a match and a mismatch.
- **Run all remaining steps** plays the rest automatically, as a backup if time is short.
- **New device** starts again with a fresh ID. The page works out the next step from the chain, so typing an existing ID resumes where it left off.

## QR codes

**On the site.** Every device report has a "Share this report" section with a QR code, the link it opens, a Copy button and a "Download QR code" button (the file is named `<device id>.png`, like Meet's samples). The QR code also prints with the report, so a printout can serve as a label. The link looks like `http://localhost:5173/?productId=LAPTOP-SN-001`, the same format Meet's generator writes, and the site sends it to `#/device/LAPTOP-SN-001`. Only IDs made of letters, digits, `.`, `_` and `-` (up to 64 characters) can have a QR code.

**From the command line.** From the repo root, Meet's generator makes the same kind of QR code:

```bash
npm run qr -- LAPTOP-SN-001 --base http://localhost:5173/
```

The base URL must match the address and port Vite is really using. If Vite printed another port (for example 5174), use `--base http://localhost:5174/`. Links with `?id=` work too.

Meet's standalone page still works as well: `npm run verify-page`, then open http://localhost:8080/verify.html.

**Scanning with a phone.** A QR code that says `localhost` only works on the computer that made it. Open the site using your computer's address on the Wi-Fi (for example `http://192.168.1.20:5173/`), start Vite with `npm run dev -- --host`, and start the node with `npx hardhat node --hostname 0.0.0.0`. The site reads from the node on the same host as the page it was opened from. QR codes made from that address then open on the phone.

## IPFS report files

When an inspection's report file is on IPFS, the report shows a **Report file** link and checks the file automatically: it fetches the file from an IPFS gateway, hashes it, and shows *Verified* only if the hash equals the one the inspector certified. In the live demo, step 7 adds the report to a local IPFS node first.

Both need a local IPFS node (`ipfs daemon`). Setup, including the one-time settings that let the demo add files from the browser, is in `docs/IPFS_REPORTS.md`. Without a node, reports say they couldn't reach IPFS, and the demo certifies by fingerprint only.

To read files from another gateway (for a hosted site), set `VITE_IPFS_GATEWAY=https://ipfs.io` (see "Settings").

## Notes

- If you restart `npm run node`, redeploy. MetaMask may also need Settings > Advanced > "Clear activity tab data" to reset its nonce.
- Reports are read straight from the RPC URL (the local node by default), so they work without MetaMask.
- The "Check a report" step reads the chosen file in your browser and never uploads it. It compares the file's SHA-256 with the recorded inspections (see `docs/REPAIR_INSPECTION.md`).
- Developer details (network, contract address, last error, last transaction) are in the collapsed "Technical details" panel in the footer.
