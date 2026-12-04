# Writing a module for the final contract

The deployed contract, `DeviceTrail` in `contracts/DeviceTrailImpl.sol`, has no logic of its own. It is made by inheriting from the roles module and from one module per group of functions.

## Why modules

Each group of functions lives in its own file, so people can work on them at the same time without editing the same lines. The final contract only lists the modules, so a change inside a module never needs a change there.

## The rules

1. A module is an `abstract contract` that inherits `AccessControl`:
   ```solidity
   abstract contract CustodyTransfer is AccessControl { ... }
   ```
2. A module implements only its own functions from `IDeviceTrail`, and no function is implemented twice.
3. Restricted functions use `onlyRole(Role.X)` from `AccessControl`, so permission checks are written the same way everywhere.
4. Events are the ones already declared in `IDeviceTrail`. Do not declare them again.
5. The file name matches the contract name and is imported by `DeviceTrailImpl.sol`.

## Who implements what

| Module file | Functions |
|---|---|
| `AccessControl.sol` | `assignRole`, `getRole` |
| `ProductRegistration.sol` | `registerProduct`, `getProduct` |
| `CustodyTransfer.sol` | `transferCustody` |
| `LifecycleStatus.sol` | `updateStatus` |
| `RepairInspection.sol` | `addRepairRecord`, `certifyInspection` |
| `RecallFlagging.sol` | `recallDevice`, `flagDevice`, `clearFlag`, `getFlag`, `isFlagged` (see [RECALL_FLAGGING.md](RECALL_FLAGGING.md)) |

## Checklist before opening a pull request

- The module compiles on its own with `npm run compile`.
- Every function listed for it in the table above is implemented.
- Every restricted function uses `onlyRole` and is covered by a test.
- Nothing outside the module's own file was edited.
