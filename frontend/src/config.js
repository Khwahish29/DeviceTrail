// Address of the deployed DeviceTrail contract.
// This is the address from the first deploy on a freshly started local node. If you restarted the node
// or deployed more than once, use the address printed by `npm run deploy:local` (also in ../deployed.json).
export const CONTRACT_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

export const HARDHAT_CHAIN_ID = 31337n;

// Reports are read straight from the local node. When the site is opened from another device (for example a phone
// that scanned a QR code on the same Wi-Fi), "127.0.0.1" would point at that device, so use the page's own host.
const host = window.location.hostname;
export const RPC_URL = host && host !== "localhost" && host !== "127.0.0.1" ? `http://${host}:8545` : "http://127.0.0.1:8545";

// Inspection report files on IPFS (docs/IPFS_REPORTS.md). Reports are read through a gateway; the default is a
// local IPFS node's gateway. A hosted site sets VITE_IPFS_GATEWAY, for example https://ipfs.io or a Pinata gateway.
// The live demo adds report files through the local node's API.
const trimSlash = (url) => url.replace(/\/+$/, "");
export const IPFS_GATEWAY = trimSlash(import.meta.env.VITE_IPFS_GATEWAY || "http://127.0.0.1:8080");
export const IPFS_API_URL = trimSlash(import.meta.env.VITE_IPFS_API_URL || "http://127.0.0.1:5001");

// Indexes match the Role and Status enums in IDeviceTrail.
export const ROLE_NAMES = ["None", "Manufacturer", "Distributor", "Refurbisher", "Inspector", "Retailer"];
// Index matches the Flag enum in contracts/RecallFlagging.sol.
export const FLAG_NAMES = ["None", "Recalled", "Stolen", "Defective"];
export const STATUS_NAMES = ["Registered", "InTransit", "Refurbishing", "Inspected", "AvailableForSale", "Sold"];

// Human-readable ABI, copied from IDeviceTrail (contracts/DeviceTrail.sol), the role module,
// the view functions of contracts/RepairInspection.sol, contracts/InspectionReports.sol and contracts/Ownership.sol.
export const ABI = [
  "function getRole(address stakeholder) view returns (uint8)",
  "function registerProduct(string productId, string model)",
  "function getProduct(string productId) view returns (tuple(string productId, string model, address currentCustodian, uint8 status, bool exists))",
  "function transferCustody(string productId, address newCustodian)",
  "function addRepairRecord(string productId, string repairDescription)",
  "function updateStatus(string productId, uint8 newStatus)",
  "function certifyInspection(string productId, bytes32 reportHash)",
  "function getRepairHistory(string productId) view returns (tuple(string description, address refurbisher, uint256 timestamp)[])",
  "function getInspections(string productId) view returns (tuple(bytes32 reportHash, address inspector, uint256 timestamp)[])",
  "function verifyInspectionReport(string productId, bytes32 reportHash) view returns (bool)",
  // contracts/InspectionReports.sol
  "function certifyInspectionWithReport(string productId, bytes32 reportHash, string cid)",
  "function getReportCid(string productId, bytes32 reportHash) view returns (string)",
  "event InspectionReportStored(string productId, bytes32 reportHash, string cid)",
  // contracts/Ownership.sol
  "function sellDevice(string productId, address buyer)",
  "function transferOwnership(string productId, address newOwner)",
  "function getOwner(string productId) view returns (address)",
  "event OwnershipTransferred(string productId, address from, address to)",
  // contracts/RecallFlagging.sol
  "function recallDevice(string productId, string reason)",
  "function flagDevice(string productId, uint8 kind, string reason)",
  "function clearFlag(string productId)",
  "function getFlag(string productId) view returns (tuple(uint8 kind, string reason, address by, uint256 timestamp))",
  "function isFlagged(string productId) view returns (bool)",
  // `by` is indexed in the contract, so it must be marked indexed here too or ethers decodes these events wrongly.
  "event DeviceRecalled(string productId, address indexed by, string reason)",
  "event DeviceFlagged(string productId, address indexed by, uint8 kind, string reason)",
  "event FlagCleared(string productId, address indexed by, uint8 previousKind)",
  "event ProductRegistered(string productId, address manufacturer)",
  "event CustodyTransferred(string productId, address from, address to)",
  "event RepairRecorded(string productId, string repairDescription)",
  "event StatusUpdated(string productId, uint8 newStatus)",
  "event InspectionCertified(string productId, address inspector, bytes32 reportHash)",
];
