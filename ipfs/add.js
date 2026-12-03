#!/usr/bin/env node
// Adds an inspection report file to IPFS and prints what an Inspector needs to certify it:
// the CID and the file's sha256 (the report hash).
//
//   npm run ipfs:add -- path/to/report.pdf
//
// Uses a local IPFS node by default, or Pinata when PINATA_JWT is set (see ipfs/client.js).
// Then certify with certifyInspectionWithReport(productId, <sha256>, <cid>).

const fs = require("fs");
const path = require("path");
const { createHash } = require("crypto");
const { addToIpfs, gatewayUrl } = require("./client");

async function main() {
  const file = process.argv[2];
  if (!file || file.startsWith("-")) {
    console.error("Usage: npm run ipfs:add -- <report file>");
    process.exitCode = 1;
    return;
  }
  const bytes = fs.readFileSync(file);
  const sha256 = "0x" + createHash("sha256").update(bytes).digest("hex");
  const { cid, via } = await addToIpfs(bytes, { name: path.basename(file) });

  console.log(`Added ${path.basename(file)} (${bytes.length} bytes) to IPFS via ${via === "pinata" ? "Pinata" : "the local node"}`);
  console.log(`  CID:          ${cid}`);
  console.log(`  Report hash:  ${sha256}`);
  console.log(`  Open it:      ${gatewayUrl(cid)}`);
  console.log(`\nCertify with: certifyInspectionWithReport("<product id>", "${sha256}", "${cid}")`);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exitCode = 1;
});
