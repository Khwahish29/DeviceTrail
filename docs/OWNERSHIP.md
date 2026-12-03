# Buyer ownership and resale

## Why

Before this module a device's history stopped at **Sold**: the contract did not know who bought it, and nothing could be recorded after the sale. Refurbished devices are often resold, so the record should keep going. This module records the buyer at the moment of sale and lets each owner hand the device to the next one.

## The ownership module (`contracts/Ownership.sol`)

`abstract contract Ownership is ProductRegistration`, inherited by the final `DeviceTrail` contract. It stores one value per device, the current owner, in its own mapping keyed by `_key(productId)`, and updates the shared product through `_load()`.

| Function | Who | What it does |
|---|---|---|
| `sellDevice(productId, buyer)` | Retailer holding the device | Records the buyer. From **AvailableForSale** it also moves the device to **Sold** (emits `StatusUpdated`). From **Sold** (a sale made earlier with `updateStatus`) it only records the buyer. |
| `transferOwnership(productId, newOwner)` | Current owner | Hands the device to a new owner (a private resale or a gift). |
| `getOwner(productId)` | Anyone | Current owner, or the zero address if the device has not been sold to a buyer yet. |

Both writes also set `currentCustodian` to the new owner, so `getProduct` always shows who has the device. Buyers are ordinary addresses: they need no role.

### Event

```solidity
event OwnershipTransferred(string productId, address from, address to);
```

`from` is the Retailer for the first sale, then the previous owner for each resale. The list of these events, oldest first, is the device's owner history.

### Revert reasons

| Revert reason | When |
|---|---|
| `Product not found` | No product with that ID |
| `Caller has the wrong role` | `sellDevice` called by anyone but a Retailer |
| `Only the current custodian` | The Retailer calling `sellDevice` does not hold the device |
| `Already sold to a buyer` | `sellDevice` on a device that already has an owner |
| `Product is not for sale` | `sellDevice` on a device that is not AvailableForSale or Sold |
| `Buyer is the seller` | The Retailer sells to itself |
| `Device has no owner yet` | `transferOwnership` before the device was sold to a buyer |
| `Only the current owner` | `transferOwnership` called by anyone but the current owner (this includes the admin and the Retailer) |
| `Already the owner` | Transfer to yourself |
| `Zero address` | `buyer` or `newOwner` is `address(0)` |

### Change to the custody module

`transferCustody` now rejects a sold device with `Device is sold`. After the sale the device belongs to its owner and moves only with `transferOwnership`, so custody and ownership can never disagree, even when the buyer is a company that holds a role.

## Where it shows up

- **Website report page** (`frontend/`): after a sale, "Currently held by" becomes **Owned by**, a new **Owners** part lists every owner in order (1st owner, bought from a Retailer; 2nd owner, received from the previous owner …), and the **History** shows "Sold to its first owner" and "Passed to a new owner".
- **QR verify page** (`qr/verify.html`): the current record shows **Owner**, a new **Owners** card lists every owner, and the history shows the sale and each resale.

Both pages still work with a contract deployed before this module: they treat a missing `getOwner` as "no owner yet".

## Tests

`test/Ownership.test.js` (24 tests):

- through `contracts/mocks/OwnershipMock.sol`, which can put a device straight into any status: every accepted sale and resale, every revert reason, and that a rejected sale changes nothing;
- on the real combined `DeviceTrail` contract: a device goes from registration through repair and inspection to a sale and a resale, `transferCustody` is blocked after the sale, and the lifecycle stays closed.

## Gas

Measured on the combined `DeviceTrail` contract (Hardhat, optimizer off, `REPORT_GAS=true npx hardhat test test/Ownership.test.js`):

| Function | Gas |
|---|---|
| `sellDevice` | 57,037–59,473 (avg 58,861) |
| `transferOwnership` | 36,990 |

`sellDevice` writes one new storage slot (the owner) and updates the shared product slot; `transferOwnership` only changes existing slots, so it costs about the same as a custody transfer. Recording a buyer and two resales therefore adds roughly 59,000 + 2 × 37,000 ≈ 133,000 gas to a device's whole life.

## Privacy

The buyer's address is public and permanent, like every other address in the history. The pages show buyers only as "Private owner" with a shortened address, but anyone reading the chain can follow a device from one owner to the next. A buyer who wants privacy can use a fresh address for each device.
