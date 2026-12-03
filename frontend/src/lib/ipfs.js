import { IPFS_API_URL, IPFS_GATEWAY } from "../config.js";
import { fingerprintOf } from "./records.js";

// Inspection report files on IPFS (docs/IPFS_REPORTS.md). The browser version of ipfs/client.js:
// it reads through a gateway, and adds files only through a local IPFS node, because a Pinata key
// must never be shipped in a web page.

export const ipfsLink = (cid) => `${IPFS_GATEWAY}/ipfs/${cid}`;

export const shortCid = (cid) => (cid.length > 20 ? `${cid.slice(0, 10)}…${cid.slice(-6)}` : cid);

// Fetches the report file and compares its SHA-256 with the hash the inspector certified.
// The gateway is not trusted: a wrong or edited file gives a different fingerprint.
// Returns { matches, bytes } or throws if the file could not be fetched.
export async function checkReportOnIpfs(cid, reportHash, { timeoutMs = 15000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(ipfsLink(cid), { signal: ctrl.signal });
    if (!res.ok) throw new Error(`The IPFS gateway answered HTTP ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    return { matches: fingerprintOf(bytes).toLowerCase() === reportHash.toLowerCase(), bytes };
  } finally {
    clearTimeout(timer);
  }
}

// Adds a file to the local IPFS node (demo only) and returns its CID. CID version 1 matches ipfs/client.js.
export async function addToLocalIpfs(bytes, name) {
  const form = new FormData();
  form.append("file", new Blob([bytes]), name);
  const res = await fetch(`${IPFS_API_URL}/api/v0/add?cid-version=1&pin=true`, { method: "POST", body: form });
  if (!res.ok) throw new Error(`The IPFS node answered HTTP ${res.status}`);
  const { Hash } = await res.json();
  if (!Hash) throw new Error("The IPFS node did not return a CID");
  return Hash;
}
