# IPFS report storage

Inspection reports can now be stored on IPFS. The Inspector adds the report file to IPFS and records its CID (its IPFS address) on-chain next to the report's hash. A device report page can then fetch the file and check it automatically, so a buyer no longer needs to be handed a copy.

The hash is still the proof. The CID only says where to find the file. The page fetches the file from an IPFS gateway, computes its SHA-256 and compares it with the certified hash, so a gateway that serves the wrong file, or a CID that points to a different file, is caught.

## The module (`contracts/InspectionReports.sol`)

`abstract contract InspectionReports is RepairInspection`, inherited by the final `DeviceTrail` contract.

### `certifyInspectionWithReport(productId, reportHash, cid)`

Certifies an inspection exactly like `certifyInspection` (same checks, same record, same `InspectionCertified` event) and stores the CID with it. Then emits `InspectionReportStored(productId, reportHash, cid)`.

Because the inspection is recorded the same way, `isInspected`, `verifyInspectionReport`, `getInspections` and the lifecycle rule "no `Inspected` without a certified inspection" all work unchanged. The plain `certifyInspection` still works for reports that are not on IPFS.

| Revert reason | When |
|---|---|
| `Caller has the wrong role` | Caller is not an Inspector |
| `Product not found` | No product with that ID |
| `Product is not being refurbished` | Status is not `Refurbishing` |
| `Empty report hash` | `reportHash` is `bytes32(0)` |
| `Report already certified` | This hash was already certified, with or without a CID, for this or any other product |
| `Empty report CID` | `cid` is `""` |
| `Report CID too long` | `cid` is longer than `MAX_CID_LENGTH` (100 bytes) |

The contract checks only the CID's length, not its format: a CIDv0 is 46 characters and a CIDv1 is 59. Checking the format on-chain would cost gas without adding safety, because the hash check catches a wrong CID anyway.

### `getReportCid(productId, reportHash)`

Returns the CID stored for that report of that product. Returns `""` when the report was certified without a CID, or when that hash was not certified for this product. Reverts with `Product not found` for an unknown ID. Needs no wallet.

### Changes to `RepairInspection`

So the new module can reuse the existing checks, two internal helpers were split out of `contracts/RepairInspection.sol`. Behavior is unchanged:

- `_certifyInspection(productId, reportHash)`: the body of `certifyInspection`
- `_hasReport(productId, reportHash)`: the loop from `verifyInspectionReport`

### ABI lines for an ethers.js page

```js
"function certifyInspectionWithReport(string productId, bytes32 reportHash, string cid)",
"function getReportCid(string productId, bytes32 reportHash) view returns (string)",
"event InspectionReportStored(string productId, bytes32 reportHash, string cid)",
```

### Tests

`test/InspectionReports.test.js` (22 tests) runs the module through `contracts/mocks/InspectionReportsMock.sol`, and checks the full `DeviceTrail` contract once.

## Adding a report to IPFS (`ipfs/`)

```bash
npm run ipfs:add -- path/to/report.pdf
```

This prints the CID and the report hash to pass to `certifyInspectionWithReport`. The helper in `ipfs/client.js` (also used by the demo script) picks where to add the file from environment variables:

| Variable | Default | Meaning |
|---|---|---|
| `PINATA_JWT` | not set | When set, files are pinned with [Pinata](https://pinata.cloud) instead of a local node. Use this for the hosted (Sepolia) version, so files stay available. |
| `IPFS_API_URL` | `http://127.0.0.1:5001` | The local IPFS node's API |
| `IPFS_GATEWAY` | `http://127.0.0.1:8080` | Where files are read back from |

Both ways use CID version 1, so the same file gets the same CID whichever service adds it.

Tests: `npm run test:ipfs` (10 tests, with a fake network, so no node is needed).

### Running a local IPFS node

Install [Kubo](https://docs.ipfs.tech/install/command-line/) (for example `brew install ipfs`), then once:

```bash
ipfs init
# let the website's live demo add files from the browser
ipfs config --json API.HTTPHeaders.Access-Control-Allow-Origin '["http://localhost:5173", "http://127.0.0.1:5173"]'
ipfs config --json API.HTTPHeaders.Access-Control-Allow-Methods '["POST"]'
```

and each time:

```bash
ipfs daemon
```

The node's gateway uses port 8080, the same port as the standalone QR verify page (`npm run verify-page`). To run both, move the gateway with `ipfs config Addresses.Gateway /ip4/127.0.0.1/tcp/8081` and set `IPFS_GATEWAY` (scripts) and `VITE_IPFS_GATEWAY` (website) to `http://127.0.0.1:8081`.

Without a node or `PINATA_JWT`, nothing breaks: the demo script and the live demo certify the report by its hash only and say so.

## On the website

- **Device report:** each inspection with a CID shows a **Report file** link, and the page checks the file automatically. It shows one of three results: *Verified* (the file's SHA-256 equals the certified hash), *does not match* (red warning), or *couldn't reach IPFS* (with a retry).
- **History:** the `InspectionReportStored` event appears as "Inspection report stored on IPFS".
- **Live demo:** step 7 adds the report to the local node and calls `certifyInspectionWithReport`.

| Setting (in `frontend/.env.local`) | Default | Meaning |
|---|---|---|
| `VITE_IPFS_GATEWAY` | `http://127.0.0.1:8080` | Gateway the report page reads files from. A hosted site can use `https://ipfs.io` or a Pinata gateway. |
| `VITE_IPFS_API_URL` | `http://127.0.0.1:5001` | Local node the live demo adds files to |

The browser never uses Pinata directly, because the Pinata key would then be visible to anyone who opens the page. Hosted uploads go through `npm run ipfs:add` with `PINATA_JWT` set.
