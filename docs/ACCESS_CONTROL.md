# Access control and the final contract

## Roles

The roles are the `Role` enum in `IDeviceTrail`: None, Manufacturer, Distributor, Refurbisher, Inspector, Retailer. An address that was never assigned a role is `None` and cannot use any restricted function.

## The roles module (`contracts/AccessControl.sol`)

| Item | Behaviour |
|---|---|
| `admin` | Set to the deployer in the constructor. |
| `assignRole(address, Role)` | Admin only. Rejects the zero address. Emits `RoleAssigned`. Assigning `None` removes a role. |
| `revokeRole(address)` | Admin only. Sets the role back to `None`. Reverts with "No role to revoke" if the address has none. Emits `RoleRevoked(stakeholder, previousRole)`. |
| `getRole(address)` | Public read of one address's role. |
| `paused` | Public flag, `false` after deploy. |
| `pause()` / `unpause()` | Admin only. Turn the emergency switch on or off. Revert with "Already paused" / "Not paused" when there is nothing to change. Emit `Paused(by)` / `Unpaused(by)`. |
| `onlyAdmin` | Modifier: reverts with "Only admin". |
| `onlyRole(Role)` | Modifier: reverts with "Caller has the wrong role" unless the caller has exactly that role. |
| `whenNotPaused` | Modifier: reverts with "Contract is paused" while `paused` is true. |

## Revoking a role

Use `revokeRole` when a partner leaves or a wallet's key is lost. The account can no longer call any function for its old role, but everything it recorded earlier stays on the chain. `assignRole(address, None)` has the same effect on the role; `revokeRole` is the clearer call and emits its own event, so the history shows that access was taken away and what it was.

## The emergency pause

If something goes wrong (a stolen key, a bug, bad data being written), the admin calls `pause()`. While paused:

- **Blocked**, with "Contract is paused": `registerProduct`, `transferCustody`, `updateStatus`, `addRepairRecord`, `certifyInspection`, `certifyInspectionWithReport`, `sellDevice`, `transferOwnership`.
- **Still allowed:** every read (`getProduct`, `getRole`, histories, `verifyInspectionReport`, ...), so buyers can still check devices; and the admin's `assignRole` / `revokeRole`, so the problem account can be removed before `unpause()`.

The check runs before the role and custody checks, so every write fails with the same message while paused.

### Rule for new modules

Every new function that changes a device's record must carry `whenNotPaused`, alongside `onlyRole` where it has one:

```solidity
function addRepairRecord(...) external whenNotPaused onlyRole(Role.Refurbisher) { ... }
```

`test/Pause.test.js` lists every write function; add new ones there so the test proves they stop.

## How the other modules use it

The other modules can use the `onlyRole` modifier from the roles module to restrict their functions to one role.

For the real product registration module and its shared storage, see `docs/PRODUCT_REGISTRATION.md`.

## The final contract (`contracts/DeviceTrailImpl.sol`)

`DeviceTrail` is the one contract that gets deployed. It only combines the modules, so it needs these files to exist, each declared as `abstract contract <Name> is AccessControl`:

- `contracts/ProductRegistration.sol`
- `contracts/CustodyTransfer.sol`
- `contracts/LifecycleStatus.sol`
- `contracts/RepairInspection.sol`

Between them the modules must implement every function of `IDeviceTrail` that the roles module does not already implement. Nothing needs changing in the final contract when a module's body changes.

## Tests

`test/AccessControl.test.js` tests the roles module, including `revokeRole` and the pause switch, through `contracts/mocks/AccessControlMock.sol`, a test-only contract with empty stubs for the other functions.

`test/Pause.test.js` deploys the full `DeviceTrail` contract and checks that every write function stops while paused, reads keep working, writes resume after `unpause()`, and a revoked account loses its role.
