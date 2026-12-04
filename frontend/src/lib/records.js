import { Contract, JsonRpcProvider, ZeroAddress, sha256 } from "ethers";
import { ABI, CHAIN_ID, CONTRACT_ADDRESS, DEPLOY_BLOCK, ROLE_NAMES, RPC_URL } from "../config.js";
import { OWNER_LABEL, STAGES } from "../labels.js";
import { UNLISTED, article, shortHash } from "../components/ui.jsx";

// Read-only provider, so reports work without any sign-in. The fixed network avoids slow network probing.
// cacheTimeout -1 turns off ethers' 250 ms read cache, which could otherwise return a history that is one step old
// right after a change.
export const provider = new JsonRpcProvider(RPC_URL, Number(CHAIN_ID), { staticNetwork: true, cacheTimeout: -1 });
const records = () => new Contract(CONTRACT_ADDRESS, ABI, provider);

// A role can change between reports, so each load keeps its own small cache instead of a global one.
function companyLookup() {
  const c = records();
  const seen = new Map();
  return (address) => {
    if (!seen.has(address)) {
      seen.set(address, c.getRole(address).then((n) => ROLE_NAMES[Number(n)]).catch(() => null));
    }
    return seen.get(address).then((role) => (!role || role === "None" ? UNLISTED : role));
  };
}
const dateOf = (seconds) => new Date(Number(seconds) * 1000);

// Public RPC endpoints (Sepolia) refuse a log search over too many blocks; the limit differs per provider.
// Start at this many blocks per request and halve on refusal, down to the smallest size.
const LOG_CHUNK = 50_000;
const LOG_CHUNK_MIN = 500;

// Every event of the given names that the contract emitted since DEPLOY_BLOCK, oldest first.
// One log search covers all names (the product ID is not indexed, so callers filter by ID). If the endpoint refuses
// the whole range at once, the range is searched in chunks. Throws only if even the smallest chunk is refused.
export async function queryEvents(c, names) {
  const iface = c.interface;
  const topics = names.map((n) => iface.getEvent(n)?.topicHash).filter(Boolean);
  const base = { address: CONTRACT_ADDRESS, topics: [topics] };
  let logs;
  try {
    logs = await provider.getLogs({ ...base, fromBlock: DEPLOY_BLOCK, toBlock: "latest" });
  } catch {
    logs = [];
    const latest = await provider.getBlockNumber();
    let size = LOG_CHUNK;
    for (let from = DEPLOY_BLOCK; from <= latest; ) {
      const to = Math.min(from + size - 1, latest);
      try {
        logs.push(...(await provider.getLogs({ ...base, fromBlock: from, toBlock: to })));
        from = to + 1;
      } catch (err) {
        if (size <= LOG_CHUNK_MIN) throw err;
        size = Math.max(LOG_CHUNK_MIN, Math.floor(size / 2));
      }
    }
  }
  return logs
    .map((log) => {
      const parsed = iface.parseLog(log);
      return parsed && { eventName: parsed.name, args: parsed.args, blockNumber: log.blockNumber, index: log.index };
    })
    .filter(Boolean)
    .sort((a, b) => a.blockNumber - b.blockNumber || a.index - b.index);
}

// Reads one device. Throws if the device does not exist or the service cannot be reached.
export async function readDevice(id) {
  const c = records();
  const p = await c.getProduct(id);
  // The holder's type of company tells a buyer who has the device. Optional, so a failure here is not fatal.
  let holderRole = null;
  try {
    holderRole = ROLE_NAMES[Number(await c.getRole(p.currentCustodian))];
  } catch {
    /* leave null */
  }
  // Set once the device is sold to a buyer. getOwner is missing on contracts deployed before the ownership
  // module, so a failed call just means "no owner".
  const owner = await c.getOwner(id).catch(() => ZeroAddress);
  // Recall or flag, if any. getFlag is missing on contracts deployed before the recall module, so a failed call
  // just means "no flag".
  const f = await c.getFlag(id).catch(() => null);
  const flag = f && Number(f.kind) !== 0 ? { kind: Number(f.kind), reason: f.reason, when: dateOf(f.timestamp) } : null;
  return {
    id, model: p.model, holder: p.currentCustodian, holderRole, status: Number(p.status), checkedAt: new Date(),
    owner: owner === ZeroAddress ? null : owner, flag,
  };
}

// Owners are usually private buyers with no role; a company that buys a device keeps its type of company.
const ownerName = (role) => (role === UNLISTED ? OWNER_LABEL.toLowerCase() : role);

// Sales and resales, oldest first, from the OwnershipTransferred events.
async function ownershipEvents(c, id) {
  const events = await queryEvents(c, ["OwnershipTransferred"]);
  return events.filter((e) => e.args.productId === id);
}

// Every owner, oldest first: { owner, ownerType, from, fromType, firstSale, current, when }
export async function readOwners(id) {
  const c = records();
  const company = companyLookup();
  const events = await ownershipEvents(c, id);
  return Promise.all(
    events.map(async (e, i) => ({
      owner: e.args.to,
      ownerType: ownerName(await company(e.args.to)),
      from: e.args.from,
      fromType: i === 0 ? await company(e.args.from) : ownerName(await company(e.args.from)),
      firstSale: i === 0,
      current: i === events.length - 1,
      when: await provider.getBlock(e.blockNumber).then((b) => (b ? dateOf(b.timestamp) : null)).catch(() => null),
    }))
  );
}

// The contract reverts with this exact text for an unknown ID.
export const isNotFound = (err) => (err.reason || err.revert?.args?.[0]) === "Product not found";

// Repairs, oldest first: { description, company, when }
export async function readRepairs(id) {
  const company = companyLookup();
  const list = await records().getRepairHistory(id);
  return Promise.all(list.map(async (r) => ({ description: r.description, company: await company(r.refurbisher), when: dateOf(r.timestamp) })));
}

// Certified inspections, oldest first: { reportId, cid, company, when }
// cid is the report file's IPFS CID, or null when it was certified by hash only. getReportCid is missing on
// contracts deployed before the IPFS module, so a failed call also means "no CID".
export async function readInspections(id) {
  const c = records();
  const company = companyLookup();
  const list = await c.getInspections(id);
  return Promise.all(list.map(async (r) => ({
    reportId: r.reportHash,
    cid: (await c.getReportCid(id, r.reportHash).catch(() => "")) || null,
    company: await company(r.inspector),
    when: dateOf(r.timestamp),
  })));
}

// SHA-256 of the file's bytes as 0x + 64 hex characters, the same convention as docs/REPAIR_INSPECTION.md.
// ethers' sha256 is plain JavaScript, so it also works when the page is opened over a LAN address.
export const fingerprintOf = (bytes) => sha256(bytes);

// True only if this exact file fingerprint was certified for this device.
export const reportMatches = (id, fingerprint) => records().verifyInspectionReport(id, fingerprint);

const EVENTS = ["ProductRegistered", "CustodyTransferred", "StatusUpdated", "RepairRecorded", "InspectionCertified", "InspectionReportStored", "OwnershipTransferred", "DeviceRecalled", "DeviceFlagged", "FlagCleared"];

// The device's full story, built from the contract's events and written in plain words: { key, title, detail, when }
export async function readHistory(id) {
  const c = records();
  const company = companyLookup();

  // The product ID is not an indexed event field, so fetch every event type at once and filter here.
  // Contracts deployed before the ownership and IPFS modules simply never emit those events.
  const events = (await queryEvents(c, EVENTS)).filter((e) => e.args.productId === id);

  // The first OwnershipTransferred is the sale; any later one is a resale.
  let sales = 0;
  const saleNumber = new Map(events.filter((e) => e.eventName === "OwnershipTransferred").map((e) => [e, sales++]));

  const blockTimes = new Map();
  const timeOf = (n) => {
    if (!blockTimes.has(n)) blockTimes.set(n, provider.getBlock(n).then((b) => (b ? dateOf(b.timestamp) : null)).catch(() => null));
    return blockTimes.get(n);
  };

  async function describe(e) {
    const a = e.args;
    switch (e.eventName) {
      case "ProductRegistered":
        return { title: "Registered", detail: `by ${article(await company(a.manufacturer))}` };
      case "CustodyTransferred":
        return { title: "Changed hands", detail: `From ${article(await company(a.from))} to ${article(await company(a.to))}` };
      case "StatusUpdated":
        return { title: `Status changed to ${STAGES[Number(a.newStatus)] ?? "a new stage"}`, detail: "" };
      case "RepairRecorded":
        return { title: "Repair recorded", detail: a.repairDescription };
      case "InspectionCertified":
        return { title: "Inspection certified", detail: `by ${article(await company(a.inspector))} · report ID ${shortHash(a.reportHash)}` };
      case "InspectionReportStored":
        return { title: "Inspection report stored on IPFS", detail: `Report ID ${shortHash(a.reportHash)} · IPFS ${a.cid}` };
      case "OwnershipTransferred":
        return saleNumber.get(e) === 0
          ? { title: "Sold to its first owner", detail: `Sold by ${article(await company(a.from))} to ${article(ownerName(await company(a.to)))}` }
          : { title: "Passed to a new owner", detail: `From the previous owner to ${article(ownerName(await company(a.to)))}` };
      case "DeviceRecalled":
        return { title: "Recalled by the manufacturer", detail: a.reason };
      case "DeviceFlagged":
        return { title: Number(a.kind) === 2 ? "Reported stolen" : "Reported defective", detail: a.reason };
      case "FlagCleared":
        return { title: "Warning removed", detail: "The administrator cleared the earlier warning" };
      default:
        return { title: e.eventName, detail: "" };
    }
  }

  return Promise.all(
    events.map(async (e) => ({ key: `${e.blockNumber}-${e.index}`, ...(await describe(e)), when: await timeOf(e.blockNumber) }))
  );
}

// A quick summary of where a device is, used by the demo page to work out the next step.
export async function readSnapshot(id) {
  const c = records();
  let p;
  try {
    p = await c.getProduct(id);
  } catch (err) {
    if (isNotFound(err)) return { exists: false };
    throw err;
  }
  const [role, repairs, inspections] = await Promise.all([
    c.getRole(p.currentCustodian).then((n) => ROLE_NAMES[Number(n)]),
    c.getRepairHistory(id),
    c.getInspections(id),
  ]);
  return { exists: true, status: Number(p.status), holderRole: role, repairs: repairs.length, inspections: inspections.length };
}
