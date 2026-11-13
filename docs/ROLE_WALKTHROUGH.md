# Role assignment walkthrough

A worked example of what happens when roles are assigned, using the accounts written by the deploy script.

## Setup

```bash
npm run node            # terminal 1
npm run deploy:local    # terminal 2, writes deployed.json
```

`deployed.json` holds the contract address and the account addresses used below.

## 1. The admin assigns a role

The deploying account is the admin. In `npx hardhat console --network localhost`:

```js
const { contract, accounts } = require("./deployed.json");
const trail = await ethers.getContractAt("DeviceTrail", contract);

await trail.assignRole(accounts.manufacturer, 1);   // 1 = Manufacturer
```

The transaction emits `RoleAssigned(stakeholder, role)` with the manufacturer address and the value 1. The deploy script has already done this for every account, so the call only repeats an existing assignment.

## 2. Anyone can read a role

```js
await trail.getRole(accounts.manufacturer);   // 1n
await trail.getRole("0x000000000000000000000000000000000000dEaD");   // 0n, never assigned
```

Reading costs no gas and works for any address. An address that was never assigned returns 0, which is Role.None.

## 3. A non-admin is rejected

```js
const [, manufacturer] = await ethers.getSigners();
await trail.connect(manufacturer).assignRole(accounts.retailer, 5);
// reverts: "Only admin"
```

Only the account that deployed the contract can change roles. Holding a role gives no right to assign roles.

## 4. Changing or removing a role

```js
await trail.assignRole(accounts.manufacturer, 0);   // back to None
```

Assigning the same address again replaces its role. Assigning None removes it. Each change emits its own `RoleAssigned`, so the full history of role changes can be rebuilt from events.

## Role values

| Value | Role |
|---|---|
| 0 | None |
| 1 | Manufacturer |
| 2 | Distributor |
| 3 | Refurbisher |
| 4 | Inspector |
| 5 | Retailer |
