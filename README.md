<div align="center">

<img src="docs/images/logo.png" alt="DeviceTrail" width="90%">

# DeviceTrail: Blockchain Provenance for Refurbished Electronics

*Every refurbished laptop has a past. One scan shows a device's complete history, from the factory to the buyer.*

<br>

![Solidity](https://img.shields.io/badge/Solidity-0.8.28-363636?logo=solidity&logoColor=white)
![Hardhat](https://img.shields.io/badge/Hardhat-2.22-FFF100?logo=ethereum&logoColor=black)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![ethers](https://img.shields.io/badge/ethers.js-v6-2535A0)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![Tests](https://img.shields.io/badge/tests-236%20passing-2EA043)
[![CI](https://github.com/Khwahish29/DeviceTrail/actions/workflows/test.yml/badge.svg)](https://github.com/Khwahish29/DeviceTrail/actions/workflows/test.yml)

**CSE 540 · Engineering Blockchain Applications · Fall B 2026 · Team 5**

[How it works](#-how-it-works) ·
[Live on Sepolia](#-live-on-sepolia) ·
[Quick start](#-quick-start) ·
[The website](#-the-website) ·
[Smart contracts](#-smart-contracts) ·
[Team](#-team)

</div>

---

## 💡 The problem

You buy a "certified refurbished" laptop. Was the battery really replaced? Who inspected it? Has it changed hands five times or once?

You have to take the seller's word for it. Repair logs sit in private databases that can be incomplete or quietly edited, and the buyer, the person with the most at stake, sees none of them.

## ✨ The solution

DeviceTrail records each step in a device's life on an Ethereum smart contract, and **only the stakeholder responsible for a step can record it**:

| | |
|---|---|
| 🏭 **Register** | The manufacturer gives each device a unique ID. Duplicates are rejected. |
| 🚚 **Transfer** | Custody moves between stakeholders, and only the current holder can hand it on. |
| 🔧 **Repair** | The refurbisher logs every repair and replaced component. |
| 🔍 **Inspect** | An independent inspector certifies the device. The report file goes to IPFS, and its SHA-256 hash and IPFS address go on-chain, so anyone can fetch the report and prove it hasn't been edited. |
| 🏷️ **Sell** | The retailer sells the device to a buyer, who is recorded as its owner. |
| 🔁 **Resell** | The owner can pass the device on, so its history keeps going after resale. |
| 🚨 **Warn** | A manufacturer can recall a device, and an inspector can flag it as stolen or defective. The report shows a clear warning. |
| 📱 **Verify** | The buyer scans a QR code and sees the full, tamper-evident history, with the inspection report checked automatically. No wallet needed. |

---

## 🧭 How it works

A device moves through six lifecycle stages **in a fixed order**. It can't skip a stage, go back, or change after it is sold.

```mermaid
flowchart LR
    A([🏭 Registered]) -->|Manufacturer / Distributor| B([🚚 InTransit])
    B -->|Refurbisher| C([🔧 Refurbishing])
    C -->|Refurbisher<br/>after a certified inspection| D([🔍 Inspected])
    D -->|Retailer| E([🏷️ AvailableForSale])
    E -->|Retailer sells to a buyer| F([✅ Sold])

    style A fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e
    style B fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    style C fill:#fef3c7,stroke:#d97706,color:#78350f
    style D fill:#dcfce7,stroke:#16a34a,color:#14532d
    style E fill:#fce7f3,stroke:#db2777,color:#831843
    style F fill:#d1fae5,stroke:#059669,color:#064e3b
```

After the sale the status stays `Sold`, and the owner can pass the device to a new owner as many times as it is resold.

Every move also requires the caller to **hold the device**. The admin manages roles, can pause the contract in an emergency and can clear a warning raised by mistake, but cannot record or change any step of a device's history.

A recall or a stolen/defective flag is a **warning next to the status**, not a stage: it never blocks a transfer or sale, so the history stays complete.

### 👥 Who can do what

| Role | Can do |
|---|---|
| **Admin** | Assign and revoke roles, pause the contract in an emergency, clear a warning raised by mistake |
| **Manufacturer** | Register devices, ship them, recall them |
| **Distributor** | Move devices in transit |
| **Refurbisher** | Start refurbishing, log repairs, mark devices inspected |
| **Inspector** | Certify an inspection report and store it on IPFS, flag a device as stolen or defective (neither needs custody) |
| **Retailer** | List devices for sale, sell them to a buyer |
| **Owner** | Pass the device on to a new owner. Needs no role. |
| **Anyone** | Read everything, with no account or wallet |

### 🛡️ Rules the contract enforces

- ❌ The same device ID can't be registered twice
- ❌ Someone who isn't holding the device can't transfer it
- ❌ The wrong role can't log a repair or change a status
- ❌ A device can't be marked `Inspected` until an inspector has certified it
- ❌ One inspection report can't be reused for a second device
- ❌ A stage can't be skipped or reversed
- ❌ Only the current owner can pass a sold device on
- ❌ Nothing can be recorded while the admin has paused the contract (reads still work)
- ❌ Only a Manufacturer can recall a device, and only an Inspector can flag one as stolen or defective
- ❌ A device holds one warning at a time, and only the admin can clear it
- ❌ An account whose role was revoked can't record anything new (its past records stay)
- ⚠️ A report file on IPFS that doesn't match the certified hash is flagged on the report page

Each rejection has a specific revert message, for example `Only the current custodian` or `Invalid status transition`.

---

## 🔗 Live on Sepolia

DeviceTrail is deployed on the Sepolia testnet, with its source code verified on Etherscan.

| | |
|---|---|
| **Website** | [devicetrail.vercel.app](https://devicetrail.vercel.app) · demo device: [LAPTOP-SN-001](https://devicetrail.vercel.app/#/device/LAPTOP-SN-001) |
| **Contract** | [`0x38d356cb551528eFc585460b86227Ec8Ce5B9FF4`](https://sepolia.etherscan.io/address/0x38d356cb551528eFc585460b86227Ec8Ce5B9FF4) |
| **Verified source** | [View on Etherscan](https://sepolia.etherscan.io/address/0x38d356cb551528eFc585460b86227Ec8Ce5B9FF4#code) |
| **Network** | Sepolia (chain ID 11155111) |

Anyone can read device records from Etherscan's **Read Contract** tab, with no wallet needed. The full deployment record is in [`deployments/sepolia.json`](deployments/sepolia.json). To deploy your own copy, see [SEPOLIA_DEPLOYMENT.md](docs/SEPOLIA_DEPLOYMENT.md).

---

## 🚀 Quick start

**Prerequisites:** Node.js 18+ and npm. MetaMask is needed only for the partner page.

```bash
# 1. Install and compile
git clone https://github.com/Khwahish29/DeviceTrail.git
cd DeviceTrail
npm install
npm run compile

# 2. Start a local blockchain (keep this terminal open)
npm run node

# 3. In a second terminal: deploy and assign roles
npm run deploy:local

# 4. (Optional) Start IPFS so inspection reports are stored there
ipfs daemon

# 5. (Optional) Take a sample laptop through its whole lifecycle
npx hardhat run scripts/demo-lifecycle.js --network localhost

# 6. Start the website
cd frontend
npm install
npm run dev
```

Open the URL Vite prints (usually **http://localhost:5173**) and look up `LAPTOP-SN-001`.

> [!TIP]
> If you restarted the node or deployed more than once, copy the contract address that `deploy:local` printed into [`frontend/src/config.js`](frontend/src/config.js).

IPFS is optional. Without it, reports are certified by their hash only. To install it and allow the website to add files, see [docs/IPFS_REPORTS.md](docs/IPFS_REPORTS.md#running-a-local-ipfs-node). To store a report yourself, run `npm run ipfs:add -- report.pdf`.

The deploy script gives each local test account one role:

| Account | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| **Role** | Admin | Manufacturer | Distributor | Refurbisher | Inspector | Retailer |

---

## 🌐 The website

| Page | What it's for |
|---|---|
| **Home** `#/` | Look up any device by ID |
| **Device report** `#/device/<id>` | A red warning if the device is recalled or flagged, then status, journey, current holder or owner, owner history, repairs, inspections with automatic IPFS report verification, report check, full history, plus a printable, shareable QR code |
| **For partners** `#/partners` | The partner dashboard: sign in with MetaMask and act on a device for your role. Register, hand over, update its stage, log repairs, certify inspections, sell, and transfer ownership. |

Recalls and flags are made directly on the contract, for example from the Hardhat console or Etherscan's **Write Contract** tab. The website shows them on the report. The dashboard's actions for each role are listed in the [frontend README](frontend/README.md#partner-dashboard).

---

## 📜 Smart contracts

The deployed `DeviceTrail` contract is built from small modules, each with its own tests and docs:

```mermaid
flowchart BT
    I[IDeviceTrail<br/><i>interface</i>] --> AC[AccessControl]
    AC --> PR[ProductRegistration]
    PR --> CT[CustodyTransfer]
    PR --> RI[RepairInspection]
    PR --> OW[Ownership]
    PR --> RF[RecallFlagging]
    RI --> IR[InspectionReports]
    RI --> LS[LifecycleStatus]
    CT --> DT{{DeviceTrail<br/><b>deployed contract</b>}}
    IR --> DT
    LS --> DT
    OW --> DT
    RF --> DT
```

| Module | Key functions | Docs |
|---|---|---|
| [`AccessControl`](contracts/AccessControl.sol) | `assignRole`, `revokeRole`, `getRole`, `pause`, `unpause` | [ACCESS_CONTROL.md](docs/ACCESS_CONTROL.md) |
| [`ProductRegistration`](contracts/ProductRegistration.sol) | `registerProduct`, `getProduct` | [PRODUCT_REGISTRATION.md](docs/PRODUCT_REGISTRATION.md) |
| [`CustodyTransfer`](contracts/CustodyTransfer.sol) | `transferCustody` | [CUSTODY_AND_QR.md](docs/CUSTODY_AND_QR.md) |
| [`RepairInspection`](contracts/RepairInspection.sol) | `addRepairRecord`, `certifyInspection`, `verifyInspectionReport` | [REPAIR_INSPECTION.md](docs/REPAIR_INSPECTION.md) |
| [`InspectionReports`](contracts/InspectionReports.sol) | `certifyInspectionWithReport`, `getReportCid` | [IPFS_REPORTS.md](docs/IPFS_REPORTS.md) |
| [`LifecycleStatus`](contracts/LifecycleStatus.sol) | `updateStatus` | [LIFECYCLE_STATUS.md](docs/LIFECYCLE_STATUS.md) |
| [`Ownership`](contracts/Ownership.sol) | `sellDevice`, `transferOwnership`, `getOwner` | [OWNERSHIP.md](docs/OWNERSHIP.md) |
| [`RecallFlagging`](contracts/RecallFlagging.sol) | `recallDevice`, `flagDevice`, `clearFlag`, `getFlag` | [RECALL_FLAGGING.md](docs/RECALL_FLAGGING.md) |
| [`DeviceTrail`](contracts/DeviceTrailImpl.sol) | Combines all of the above | [DEPLOYMENT.md](docs/DEPLOYMENT.md) (local) · [SEPOLIA_DEPLOYMENT.md](docs/SEPOLIA_DEPLOYMENT.md) (testnet) |

**Events:** `RoleAssigned` · `RoleRevoked` · `Paused` · `Unpaused` · `ProductRegistered` · `CustodyTransferred` · `RepairRecorded` · `InspectionCertified` · `InspectionReportStored` · `StatusUpdated` · `OwnershipTransferred` · `DeviceRecalled` · `DeviceFlagged` · `FlagCleared`. The website rebuilds each device's history from these events.

---

## 📚 Developer guides

| Guide | What it covers |
|---|---|
| [HARDHAT_SETUP.md](docs/HARDHAT_SETUP.md) | Project layout, compiler and network config, every npm script, first run |
| [MODULES.md](docs/MODULES.md) | How the modules combine into the deployed contract, and the rules for writing a new one |
| [ROLE_WALKTHROUGH.md](docs/ROLE_WALKTHROUGH.md) | Worked example: assigning, reading, changing and removing roles in the Hardhat console |
| [ROLES_TESTS.md](docs/ROLES_TESTS.md) | What the roles and deploy-script tests check |
| [TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Common compile, deploy and git errors, with the fix for each |

---

## 🧪 Testing

```bash
npm test            # 222 smart contract and deploy script tests
npm run test:qr     # 4 QR generator tests
npm run test:ipfs   # 10 IPFS upload tests
npm run test:gas    # the contract tests again, plus a gas report in gas-report.txt
```

The contract tests run on Hardhat's in-memory network and the IPFS tests use a fake network, so you don't need `npm run node` or an IPFS node running.

**Continuous integration:** a [GitHub Actions workflow](.github/workflows/test.yml) runs all of these and builds the website on every push and pull request. The gas report is saved with each run.

### ⛽ Gas costs

Average gas per call, from `npm run test:gas` (Solidity 0.8.28, optimizer on, 200 runs):

| Function | Avg gas | | Function | Avg gas |
|---|---:|---|---|---:|
| `registerProduct` | 98,017 | | `sellDevice` | 59,914 |
| `transferCustody` | 37,594 | | `transferOwnership` | 38,422 |
| `updateStatus` | 36,003 | | `recallDevice` | 120,189 |
| `addRepairRecord` | 120,222 | | `flagDevice` | 123,428 |
| `certifyInspection` | 141,763 | | `clearFlag` | 40,126 |
| `certifyInspectionWithReport` | 217,128 | | `assignRole` | 47,849 |
| `pause` / `unpause` | 46,803 / 24,898 | | `revokeRole` | 26,008 |

Deploying `DeviceTrail` costs about 3.37 million gas, 5.6% of the block limit. Calls that store text (repairs, reasons, CIDs) cost more for longer text.

---

## 🗂️ Project structure

```text
DeviceTrail/
├── contracts/          Solidity modules, the interface, and test mocks
├── test/               Hardhat tests, one file per module
├── scripts/
│   ├── deploy.js           deploy + assign roles, writes deployed.json
│   ├── deploy-sepolia.js   deploy to Sepolia, assign roles, verify on Etherscan
│   ├── verify-sepolia.js   re-run Etherscan verification
│   └── demo-lifecycle.js   take LAPTOP-SN-001 through every feature, from registration to resale
├── deployments/        sepolia.json: the live testnet contract address
├── frontend/           React + Vite + ethers buyer-facing site
├── ipfs/               add inspection reports to IPFS (local node or Pinata)
├── qr/                 QR code generator and a standalone verify page
├── docs/               Per-module design notes and developer guides
└── .github/workflows/  CI: runs every test and builds the website on each push
```

## 🛠️ Tech stack

| Layer | Technology |
|---|---|
| Blockchain | Ethereum: local Hardhat network, Sepolia testnet |
| Smart contracts | Solidity 0.8.28 |
| Development and testing | Hardhat, Hardhat Toolbox, Mocha/Chai, hardhat-gas-reporter |
| Frontend | React 18, Vite 5 |
| Blockchain client | ethers.js v6, MetaMask |
| QR codes | `qrcode` |
| Report storage | IPFS (a local Kubo node, or Pinata) |
| Report integrity | SHA-256 hashes stored on-chain |
| Hosting and CI | Vercel (website), Etherscan (verified source), GitHub Actions |

---

## 👩‍💻 Team

<div align="center">

**CSE 540 – Team 5**

Khwahish Patel · Prakruti Dangi · Kaushha Trivedi · Meet Patel · Harsh Modi

</div>

---

<div align="center">
<sub>Built for educational purposes as part of CSE 540 – Engineering Blockchain Applications.</sub>
</div>
