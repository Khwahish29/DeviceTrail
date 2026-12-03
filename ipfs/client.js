// Adds inspection report files to IPFS and reads them back. Used by ipfs/add.js and
// scripts/demo-lifecycle.js; the website has its own copy in frontend/src/lib/ipfs.js.
//
// Two ways to add a file, picked from environment variables:
//   PINATA_JWT set   -> Pinata's pinning service (needed when the site is hosted, e.g. on Sepolia)
//   otherwise        -> a local IPFS node (Kubo) at IPFS_API_URL, default http://127.0.0.1:5001
// Files are read back through an IPFS gateway, IPFS_GATEWAY, default http://127.0.0.1:8080.
//
// Both use CID version 1, so the same file gets the same CID either way (see docs/IPFS_REPORTS.md).

const DEFAULTS = {
  apiUrl: "http://127.0.0.1:5001",
  gateway: "http://127.0.0.1:8080",
  pinataUrl: "https://api.pinata.cloud/pinning/pinFileToIPFS",
};

const trimSlash = (url) => url.replace(/\/+$/, "");

function ipfsSettings(env = process.env) {
  return {
    pinataJwt: env.PINATA_JWT || null,
    apiUrl: trimSlash(env.IPFS_API_URL || DEFAULTS.apiUrl),
    gateway: trimSlash(env.IPFS_GATEWAY || DEFAULTS.gateway),
    pinataUrl: env.PINATA_URL || DEFAULTS.pinataUrl,
  };
}

// Loose shape check for the CIDs this project produces: CIDv0 ("Qm" + 44 base58 characters)
// or CIDv1 in base32 ("b" + lowercase base32). The contract accepts up to 100 characters.
function looksLikeCid(cid) {
  return typeof cid === "string" && (/^Qm[1-9A-HJ-NP-Za-km-z]{44}$/.test(cid) || /^b[a-z2-7]{20,99}$/.test(cid));
}

async function readJson(res, service) {
  const text = await res.text();
  if (!res.ok) throw new Error(`${service} refused the upload (HTTP ${res.status}): ${text.slice(0, 200)}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${service} sent a reply that is not JSON: ${text.slice(0, 200)}`);
  }
}

// Adds the bytes as one file and returns { cid, via } where via is "pinata" or "local".
async function addToIpfs(bytes, { name = "report.txt", env = process.env, fetchImpl = fetch } = {}) {
  const s = ipfsSettings(env);
  const form = new FormData();
  form.append("file", new Blob([bytes]), name);

  let cid;
  let via;
  if (s.pinataJwt) {
    via = "pinata";
    form.append("pinataOptions", JSON.stringify({ cidVersion: 1 }));
    form.append("pinataMetadata", JSON.stringify({ name }));
    let res;
    try {
      res = await fetchImpl(s.pinataUrl, { method: "POST", headers: { Authorization: `Bearer ${s.pinataJwt}` }, body: form });
    } catch (e) {
      throw new Error(`Could not reach Pinata at ${s.pinataUrl}: ${e.cause?.code || e.message}`);
    }
    cid = (await readJson(res, "Pinata")).IpfsHash;
  } else {
    via = "local";
    const url = `${s.apiUrl}/api/v0/add?cid-version=1&pin=true`;
    let res;
    try {
      res = await fetchImpl(url, { method: "POST", body: form });
    } catch (e) {
      throw new Error(
        `Could not reach an IPFS node at ${s.apiUrl} (${e.cause?.code || e.message}). ` +
          "Start one with `ipfs daemon`, or set PINATA_JWT to use Pinata."
      );
    }
    cid = (await readJson(res, "The IPFS node")).Hash;
  }

  if (!looksLikeCid(cid)) throw new Error(`Got an unexpected CID back: ${JSON.stringify(cid)}`);
  return { cid, via };
}

const gatewayUrl = (cid, env = process.env) => `${ipfsSettings(env).gateway}/ipfs/${cid}`;

// Fetches a file from the gateway and returns its bytes.
async function fetchFromIpfs(cid, { env = process.env, fetchImpl = fetch } = {}) {
  const url = gatewayUrl(cid, env);
  let res;
  try {
    res = await fetchImpl(url);
  } catch (e) {
    throw new Error(`Could not reach the IPFS gateway at ${url}: ${e.cause?.code || e.message}`);
  }
  if (!res.ok) throw new Error(`The IPFS gateway answered HTTP ${res.status} for ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}

module.exports = { addToIpfs, fetchFromIpfs, gatewayUrl, ipfsSettings, looksLikeCid };
