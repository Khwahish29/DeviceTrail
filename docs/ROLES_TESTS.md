# Tests for the roles module and the deploy script

Run both files with `npm test`.

## `test/AccessControl.test.js`

The roles module is tested through `contracts/mocks/AccessControlMock.sol`. The mock adds one function restricted to the Manufacturer role and empty stubs for the other interface functions, so the roles code can be tested before the other modules exist.

| Test | What it checks |
|---|---|
| makes the deployer the admin | `admin()` equals the deploying account |
| returns Role.None for an address with no role | the default role is None |
| lets the admin assign a role and emits RoleAssigned | role is stored, event has the right address and role |
| lets the admin change or remove a role | assigning None clears a role |
| rejects role assignment from a non-admin | reverts with "Only admin" |
| rejects the zero address | reverts with "Zero address" |
| onlyRole accepts the right role and rejects every other one | reverts with "Caller has the wrong role" |
| revokeRole removes the role and emits RoleRevoked with the old role | role is None, event carries the previous role |
| revokeRole stops the revoked account from using its old role | reverts with "Caller has the wrong role" |
| revokeRole rejects an address with no role, and a non-admin | "No role to revoke", "Only admin" |
| pause switch: starts unpaused, pause/unpause with events | `paused()` flips, `Paused`/`Unpaused` emitted |
| pause switch: non-admin, double pause, unpause when not paused | "Only admin", "Already paused", "Not paused" |
| roles can still be managed while paused | assignRole and revokeRole work while paused |

## `test/Pause.test.js`

Uses the full `DeviceTrail` contract.

| Test | What it checks |
|---|---|
| blocks every write function while paused | all 8 write functions revert with "Contract is paused" |
| keeps reads working while paused | getProduct and getRole still answer |
| lets records be added again after unpause | transferCustody works again |
| a revoked manufacturer can no longer register devices | new registration rejected, old device still on record |

## `test/deploy.test.js`

Runs the deploy script and reads back `deployed.json` and the contract.

| Test | What it checks |
|---|---|
| writes the contract address and six accounts to deployed.json | file exists and has the contract and all accounts |
| uses a different account for every stakeholder | no two accounts are the same |
| gives each stakeholder the expected role | one check per account: manufacturer, distributor, refurbisher, inspector, retailer, and None for the admin |

## Running with the real contract

These tests compile every file in `contracts/`, so they only pass once the four module files imported by `DeviceTrailImpl.sol` exist.
