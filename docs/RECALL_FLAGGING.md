# Recall and flagging

## Why

A device can turn out to be unsafe or untrustworthy after it has been registered, repaired and even sold: a manufacturer finds a faulty battery batch, or an inspector learns a device was stolen. Buyers need to see that warning when they check a device. This module lets the right stakeholder raise a warning on the chain, and the report page shows it clearly.

## The recall module (`contracts/RecallFlagging.sol`)

`abstract contract RecallFlagging is ProductRegistration`, inherited by the final `DeviceTrail` contract. It stores one record per device in its own mapping keyed by `_key(productId)`, and checks the device exists through `_load()`.

A flag is **separate from the lifecycle status**. A recalled device keeps its stage (Registered … Sold), and the report shows a warning next to it. A flag never blocks custody, status or ownership changes, so the device's history stays complete.

```solidity
enum Flag { None, Recalled, Stolen, Defective }

struct FlagRecord {
    Flag kind;
    string reason;
    address by;
    uint256 timestamp;
}
```

| Function | Who | What it does |
|---|---|---|
| `recallDevice(productId, reason)` | Any Manufacturer | Marks the device **Recalled**. |
| `flagDevice(productId, kind, reason)` | Any Inspector | Marks the device **Stolen** or **Defective**. Other kinds are rejected. |
| `clearFlag(productId)` | Admin | Removes the flag, for example when a stolen device is recovered or a flag was a mistake. |
| `getFlag(productId)` | Anyone | Returns the `FlagRecord`. `kind` is `None` (and the other fields are empty) for a clean device. |
| `isFlagged(productId)` | Anyone | `true` if the device has a flag. |

A device holds one flag at a time. To change it, the admin clears it first. `recallDevice` and `flagDevice` stop while the contract is paused; `clearFlag` and the reads keep working, like role management.

### Events

```solidity
event DeviceRecalled(string productId, address indexed by, string reason);
event DeviceFlagged(string productId, address indexed by, Flag kind, string reason);
event FlagCleared(string productId, address indexed by, Flag previousKind);
```

The events, oldest first, are the device's flag history.

### Revert reasons

| Revert reason | When |
|---|---|
| `Product not found` | No product with that ID (also for the reads) |
| `Caller has the wrong role` | `recallDevice` by anyone but a Manufacturer, or `flagDevice` by anyone but an Inspector (this includes the admin) |
| `Invalid flag` | `flagDevice` with `None` or `Recalled` |
| `Device already flagged` | Recall or flag on a device that already has a flag |
| `Only admin` | `clearFlag` by anyone but the admin |
| `Device is not flagged` | `clearFlag` on a clean device |
| `Contract is paused` | `recallDevice` or `flagDevice` while paused |

## Where it shows up

- **Website report page** (`frontend/`): a red **Warning** banner appears above the device title with the advice for a buyer, the reason, who raised it and when. The **History** shows "Recalled by the manufacturer", "Reported stolen", "Reported defective" and "Warning removed".
- The report page still works with a contract deployed before this module: it treats a missing `getFlag` as "no flag".

## For the demo script and the partner dashboard

Call signatures (ABI strings are already in `frontend/src/config.js`):

```
recallDevice(string productId, string reason)                 // as the Manufacturer
flagDevice(string productId, uint8 kind, string reason)       // as the Inspector; kind 2 = Stolen, 3 = Defective
clearFlag(string productId)                                   // as the Administrator
getFlag(string productId) view returns (kind, reason, by, timestamp)
```

## Tests

`test/RecallFlagging.test.js` (21 tests), on the real combined `DeviceTrail` contract: a clean device, every accepted recall, flag and clear, every revert reason, who may and may not call each function, the pause switch, and that a flagged device keeps moving through custody and status.

## Size note

Adding this module pushed the combined contract over the 24 KB deployment limit, so `hardhat.config.js` now turns the optimizer on (200 runs).
