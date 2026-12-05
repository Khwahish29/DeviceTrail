# Lifecycle status

## Why

A buyer needs to know where a device is in its life: still at the factory, being repaired, inspected or already sold. This module records that stage on the chain and moves it forward one step at a time. Only the stakeholder responsible for the next step, while it holds the device, can move it. A device can't reach **Inspected** until an inspector has certified it.

## The lifecycle module (`contracts/LifecycleStatus.sol`)

`abstract contract LifecycleStatus is RepairInspection`, inherited by the final `DeviceTrail` contract. It has one public function, `updateStatus(productId, newStatus)`, and keeps no storage of its own: it reads and updates the `status` field of the shared product through `_load()`.

### The six stages

The `Status` enum in `contracts/DeviceTrail.sol` (`IDeviceTrail`), in order:

```mermaid
flowchart LR
    A([🏭 Registered]) -->|Manufacturer / Distributor| B([🚚 InTransit])
    B -->|Refurbisher| C([🔧 Refurbishing])
    C -->|Refurbisher<br/>after a certified inspection| D([🔍 Inspected])
    D -->|Retailer| E([🏷️ AvailableForSale])
    E -->|Retailer| F([✅ Sold])

    style A fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e
    style B fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    style C fill:#fef3c7,stroke:#d97706,color:#78350f
    style D fill:#dcfce7,stroke:#16a34a,color:#14532d
    style E fill:#fce7f3,stroke:#db2777,color:#831843
    style F fill:#d1fae5,stroke:#059669,color:#064e3b
```

A device starts in `Registered` when `registerProduct` creates it. `updateStatus` can never move a device back into `Registered`.

### Allowed transitions

`_nextStatus` gives the one stage that may follow each stage, and `_isAllowedRole` gives who may move a device into it. In every case the caller must also be the device's current custodian.

| From | To | Role(s) allowed | Extra condition |
|---|---|---|---|
| `Registered` (0) | `InTransit` (1) | Manufacturer or Distributor | Caller holds the device |
| `InTransit` (1) | `Refurbishing` (2) | Refurbisher | Caller holds the device |
| `Refurbishing` (2) | `Inspected` (3) | Refurbisher | Caller holds the device, and `isInspected(productId)` is true (at least one certified inspection) |
| `Inspected` (3) | `AvailableForSale` (4) | Retailer | Caller holds the device |
| `AvailableForSale` (4) | `Sold` (5) | Retailer | Caller holds the device |

### Order of checks

`updateStatus` runs its checks in a fixed order and stops at the first failure:

1. `Contract is paused`: the admin has paused the contract (`whenNotPaused` from `AccessControl`).
2. `Product not found`: no product with that ID (`_load`).
3. `Caller has no role`: the caller has no role. This includes the admin, unless the admin was given a role, and a custodian whose role was removed.
4. `Invalid status transition`: `newStatus` is not the one stage that follows the current one. This includes skipping a stage, going back, staying in the same stage, and any call on a `Sold` device.
5. `Caller has the wrong role`: the caller's role may not move a device into `newStatus`.
6. `Only the current custodian`: the caller has the right role but does not hold the device.
7. `No certified inspection`: only for a move to `Inspected`, when no inspection has been certified for the device.

Because the order is fixed, each failure has one predictable reason. For example, a Retailer who asks to move a `Registered` device to `Refurbishing` fails on the transition (4), not the role (5). The tests check every neighbouring pair of checks in this order.

If every check passes, the status changes and `StatusUpdated` is emitted. Nothing else about the product changes: not the ID, the model or the custodian.

### Rules that follow from the code

- **No skipping.** Only the single next stage is accepted.
- **No going back.** No stage has an earlier stage as its next one, and nobody may move a device into `Registered`.
- **Sold is the end.** `Sold` has no next stage, so every `updateStatus` call on a sold device reverts with `Invalid status transition`.
- **No admin override.** The admin follows the same rules as everyone else, as with `transferCustody`.
- **Sale and ownership** (`contracts/Ownership.sol`). A Retailer can reach `Sold` in two ways. `sellDevice(productId, buyer)` on an `AvailableForSale` device sets the status to `Sold` itself, emits `StatusUpdated`, and records the buyer as owner in the same call. Or the Retailer calls `updateStatus(productId, Sold)` first, with no buyer, and can still record the buyer later with `sellDevice`, which accepts a device that is already `Sold`. After the sale the status stays `Sold`, and the device moves between owners with `transferOwnership`.
- **Recalls and flags don't change the stage** (`contracts/RecallFlagging.sol`). A flag is stored apart from the status, and `updateStatus` does not check it. A recalled or flagged device keeps its stage and can still move forward.

### Event

```solidity
event StatusUpdated(string productId, Status newStatus);
```

Declared in `IDeviceTrail`. It is emitted by every successful `updateStatus`, and by `sellDevice` when it moves an `AvailableForSale` device to `Sold`.

## How it connects to other modules

| Uses | From | For |
|---|---|---|
| `_load(productId)` | `ProductRegistration` | Finds the shared product (or reverts with `Product not found`) and updates its `status` |
| `getRole(address)` | `AccessControl` | The caller's role, checked by `_isAllowedRole` |
| `whenNotPaused` | `AccessControl` | Stops status changes while the contract is paused |
| `isInspected(productId)` | `RepairInspection` | Blocks `Inspected` until an inspection is certified. This is the only reason the module extends `RepairInspection` instead of `ProductRegistration`. |

## Where it shows up

- **Website report page** (`frontend/`): the device's current stage and its journey come from `getProduct`. The **History** turns each `StatusUpdated` event into a line such as "Status changed to In transit", in order with the other events.
- **Partner dashboard** (`frontend/`, `#/partners`): each role sees only its own stage buttons (Mark as shipped, Start refurbishing, Mark inspected, List for sale, Mark sold). A button the device's state doesn't allow is greyed out with the reason, using the same rules as above.
- **QR verify page** (`qr/verify.html`): the history shows each `StatusUpdated` event as a status line.

## Example

Start a local chain and deploy, as in [DEPLOYMENT.md](DEPLOYMENT.md):

```bash
npm run node            # terminal 1
npm run deploy:local    # terminal 2, writes deployed.json
```

Then in `npx hardhat console --network localhost`. Signers 1 to 5 are the Manufacturer, Distributor, Refurbisher, Inspector and Retailer the deploy script set up:

```js
const { contract } = require("./deployed.json");
const trail = await ethers.getContractAt("DeviceTrail", contract);
const [, manufacturer, , refurbisher] = await ethers.getSigners();

// The Manufacturer registers the device, ships it and hands it to the Refurbisher.
await trail.connect(manufacturer).registerProduct("LAPTOP-SN-100", "ThinkPad X1");
await trail.connect(manufacturer).updateStatus("LAPTOP-SN-100", 1);            // 1 = InTransit
await trail.connect(manufacturer).transferCustody("LAPTOP-SN-100", refurbisher.address);

// The Refurbisher, now holding it, starts refurbishing.
await trail.connect(refurbisher).updateStatus("LAPTOP-SN-100", 2);             // 2 = Refurbishing
(await trail.getProduct("LAPTOP-SN-100")).status;                              // 2n
```

The last `updateStatus` emits `StatusUpdated("LAPTOP-SN-100", 2)`.

A refused call: the Refurbisher tries to mark the device inspected before any inspector has certified it.

```js
await trail.connect(refurbisher).updateStatus("LAPTOP-SN-100", 3);             // 3 = Inspected
// reverts: "No certified inspection"
```

Nothing changes: the status is still 2 (Refurbishing). Once an Inspector has called `certifyInspection` for the device ([REPAIR_INSPECTION.md](REPAIR_INSPECTION.md)), the same call succeeds.

## Tests

`test/LifecycleStatus.test.js` (68 tests) runs the module through `contracts/mocks/LifecycleStatusMock.sol`. The mock adds `setCustodian` and `setStatus`, which put a device in any state without walking the chain, and stubs `transferCustody`. `registerProduct`, `addRepairRecord` and `certifyInspection` are the real ones.

- **Valid transitions** (8): each of the five steps, including a Distributor moving a device it holds to `InTransit`, plus the whole chain from `Registered` to `Sold` and a check that only the status changes.
- **Invalid transitions** (43): all 36 (from, to) pairs, where only the five one-step-forward pairs succeed and the rest revert with `Invalid status transition`. Also: skipping, going back, staying in the same stage, `Sold` as the end, `Inspected` without a certified inspection, a failed call that changes nothing and emits no event, and a raw call with a status value outside the enum.
- **Unauthorized callers** (9): no role, the admin (with and without a role), the wrong role for three transitions, the right role without custody, a former custodian, and a custodian whose role was removed.
- **Product existence** (3): an unknown ID, an empty ID, and a call that moves only the product it names.
- **Check order** (5): each neighbouring pair of checks in `updateStatus` fails with the earlier check's message.

The pause check is tested with every other write function in `test/Pause.test.js`.

```bash
npx hardhat test test/LifecycleStatus.test.js
```
