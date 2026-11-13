# Troubleshooting

Problems that come up when compiling, testing and deploying, with the fix for each.

## Compiling and testing

| Problem | Cause and fix |
|---|---|
| `HH700: Artifact for contract "DeviceTrail" not found` | The module files imported by `contracts/DeviceTrailImpl.sol` are missing or do not compile. Check that `ProductRegistration.sol`, `CustodyTransfer.sol`, `LifecycleStatus.sol` and `RepairInspection.sol` exist. |
| `Source "./ProductRegistration.sol" not found` | Same cause. Hardhat compiles every file in `contracts/`, so one missing import breaks the roles tests too. |
| First `npm run compile` is slow or fails | The compiler is downloaded on first use. Check the internet connection and run it again. |
| `Contract should be marked as abstract` | A function of `IDeviceTrail` is not implemented by any module. Each function must be implemented exactly once. |
| `Derived contract must override function` | Two modules implement the same function. Remove it from one of them. |

## Deploying

| Problem | Cause and fix |
|---|---|
| `ECONNREFUSED 127.0.0.1:8545` | The local chain is not running. Start `npm run node` in another terminal. |
| `deployed.json` is missing | Run `npm run deploy:local` first. The file is created on every deploy. |
| `Only admin` when assigning roles | The call was not sent from the deploying account (the first account). |
| Addresses in `deployed.json` no longer match the running chain | The chain was restarted. Restarting resets it, so deploy again. |

## Git and the editor

| Problem | Cause and fix |
|---|---|
| Source Control shows thousands of changes | The files are usually `node_modules/`, which `.gitignore` already covers. Run `git status --short` in the terminal. If it prints nothing, reload the editor window. |
| `zsh: command not found: #` | A comment line from a command block was pasted into the terminal. It is harmless. |
| `git am` stops with a dirty-tree error | Commit or remove local changes first, then run it again. If a patch is half applied, run `git am --abort`. |
| A deleted file reappears after switching branches | An open editor tab saved it back to disk. Close the tab without saving and delete the file. |
