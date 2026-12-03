// Run with: npm run test:ipfs
// Uses a fake fetch, so it needs no network and no IPFS node.
const test = require("node:test");
const assert = require("node:assert/strict");
const { addToIpfs, fetchFromIpfs, gatewayUrl, ipfsSettings, looksLikeCid } = require("./client");

const CID = "bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku";
const bytes = new TextEncoder().encode("DeviceTrail inspection report");

// Records each request and answers with the given status and body.
function fakeFetch(status, body) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url, init });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  };
  fn.calls = calls;
  return fn;
}

test("adds to the local node with CID version 1 and returns its CID", async () => {
  const f = fakeFetch(200, { Name: "report.txt", Hash: CID, Size: "37" });
  const r = await addToIpfs(bytes, { env: {}, fetchImpl: f });
  assert.deepEqual(r, { cid: CID, via: "local" });
  assert.equal(f.calls[0].url, "http://127.0.0.1:5001/api/v0/add?cid-version=1&pin=true");
  assert.equal(f.calls[0].init.method, "POST");
  const file = f.calls[0].init.body.get("file");
  assert.equal(file.name, "report.txt");
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), bytes);
});

test("uses IPFS_API_URL and ignores a trailing slash", async () => {
  const f = fakeFetch(200, { Hash: CID });
  await addToIpfs(bytes, { env: { IPFS_API_URL: "http://10.0.0.5:5001/" }, fetchImpl: f });
  assert.equal(f.calls[0].url, "http://10.0.0.5:5001/api/v0/add?cid-version=1&pin=true");
});

test("uses Pinata when PINATA_JWT is set", async () => {
  const f = fakeFetch(200, { IpfsHash: CID, PinSize: 37 });
  const r = await addToIpfs(bytes, { name: "r.pdf", env: { PINATA_JWT: "secret-token" }, fetchImpl: f });
  assert.deepEqual(r, { cid: CID, via: "pinata" });
  assert.equal(f.calls[0].url, "https://api.pinata.cloud/pinning/pinFileToIPFS");
  assert.equal(f.calls[0].init.headers.Authorization, "Bearer secret-token");
  const form = f.calls[0].init.body;
  assert.deepEqual(JSON.parse(form.get("pinataOptions")), { cidVersion: 1 });
  assert.equal(form.get("file").name, "r.pdf");
});

test("explains how to start a node when none is running", async () => {
  const down = async () => {
    throw new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } });
  };
  await assert.rejects(addToIpfs(bytes, { env: {}, fetchImpl: down }), /ECONNREFUSED.*ipfs daemon.*PINATA_JWT/s);
});

test("reports an HTTP error from the service", async () => {
  await assert.rejects(
    addToIpfs(bytes, { env: { PINATA_JWT: "bad" }, fetchImpl: fakeFetch(401, "Unauthorized") }),
    /Pinata refused the upload \(HTTP 401\): Unauthorized/
  );
});

test("refuses a reply without a valid CID", async () => {
  await assert.rejects(addToIpfs(bytes, { env: {}, fetchImpl: fakeFetch(200, { Hash: "not a cid" }) }), /unexpected CID/);
  await assert.rejects(addToIpfs(bytes, { env: {}, fetchImpl: fakeFetch(200, "<html>") }), /not JSON/);
});

test("fetches a file back through the gateway", async () => {
  const f = async (url) => {
    assert.equal(url, `https://gateway.example/ipfs/${CID}`);
    return new Response(bytes);
  };
  const got = await fetchFromIpfs(CID, { env: { IPFS_GATEWAY: "https://gateway.example/" }, fetchImpl: f });
  assert.deepEqual(got, bytes);
});

test("fails clearly when the gateway does not have the file", async () => {
  await assert.rejects(fetchFromIpfs(CID, { env: {}, fetchImpl: fakeFetch(404, "not found") }), /HTTP 404/);
});

test("builds gateway links and default settings", () => {
  assert.equal(gatewayUrl(CID, {}), `http://127.0.0.1:8080/ipfs/${CID}`);
  assert.deepEqual(ipfsSettings({}), {
    pinataJwt: null,
    apiUrl: "http://127.0.0.1:5001",
    gateway: "http://127.0.0.1:8080",
    pinataUrl: "https://api.pinata.cloud/pinning/pinFileToIPFS",
  });
});

test("recognises CIDv0 and CIDv1 and rejects other text", () => {
  assert.equal(looksLikeCid(CID), true);
  assert.equal(looksLikeCid("QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG"), true);
  for (const bad of ["", "Qm123", "BAFKREI", "bafk rei", null, 42, "b" + "a".repeat(100)]) {
    assert.equal(looksLikeCid(bad), false, String(bad));
  }
});
