// What a signed-in partner can do with a device, worked out from the same checks the contracts run
// (contracts/CustodyTransfer.sol, LifecycleStatus.sol, RepairInspection.sol, InspectionReports.sol, Ownership.sol).
// The page uses this to show only the actions a role has, and to explain up front why one is not possible yet.
// The contract still checks everything; these rules only save the partner a refused transaction.
// Kept free of browser APIs so it can be tested from Node.
import { STAGES } from "../labels.js";

export const STATUS = { Registered: 0, InTransit: 1, Refurbishing: 2, Inspected: 3, AvailableForSale: 4, Sold: 5 };

const same = (a, b) => Boolean(a && b) && a.toLowerCase() === b.toLowerCase();

const NOT_HOLDER = "You don’t hold this device right now.";

// updateStatus allows exactly one next stage (LifecycleStatus._nextStatus).
function stageReason(device, to) {
  if (device.status === to - 1) return null;
  if (device.status >= to) return `This device has already passed this stage. It is now “${STAGES[device.status]}”.`;
  return `This device must be “${STAGES[to - 1]}” first. It is now “${STAGES[device.status]}”.`;
}

// Moving into `to`: right stage, then holder, then (for Inspected) a certified inspection. Role is checked by `roles`.
function statusRule(to) {
  return (d, me) => stageReason(d, to) || (!same(d.holder, me) && NOT_HOLDER) || (to === STATUS.Inspected && !d.inspected && "An inspector must certify this device’s inspection first.") || null;
}

// Each action: who sees it (roles, or show()), and blocked(device, myAddress) → one-line reason or null.
// kind tells the page which form to draw.
export const ACTIONS = [
  {
    key: "handOver", kind: "handOver", title: "Hand over device",
    description: "Pass this device to the next partner company, for example from the distributor to the refurbisher.",
    // transferCustody has no role restriction beyond "has a role", so any partner holding the device can pass it on.
    // Inspectors normally never hold devices, so for them it appears only when they do.
    roles: ["Manufacturer", "Distributor", "Refurbisher", "Retailer"],
    show: (d, me, role) => role === "Inspector" && same(d.holder, me),
    blocked: (d, me) =>
      (d.status === STATUS.Sold && (d.owner
        ? "This device has been sold. Only its owner can pass it on now."
        : "This device is marked as sold, so it can’t be handed to another company. Record the buyer with “Sell to a buyer”.")) ||
      (!same(d.holder, me) && NOT_HOLDER) ||
      null,
  },
  {
    key: "inTransit", kind: "status", to: STATUS.InTransit, title: "Mark as shipped",
    description: "Records that the device has left you and is in transit.",
    roles: ["Manufacturer", "Distributor"],
    blocked: statusRule(STATUS.InTransit),
  },
  {
    key: "refurbishing", kind: "status", to: STATUS.Refurbishing, title: "Start refurbishing",
    description: "Records that you have started refurbishing the device. Repairs can be logged from then on.",
    roles: ["Refurbisher"],
    blocked: statusRule(STATUS.Refurbishing),
  },
  {
    key: "repair", kind: "repair", title: "Log a repair",
    description: "Adds a repair to the device’s history. Repairs can’t be edited or deleted later.",
    roles: ["Refurbisher"],
    blocked: (d, me) => (!same(d.holder, me) && NOT_HOLDER) || (d.status !== STATUS.Refurbishing && `Repairs can be logged only while the device is “${STAGES[STATUS.Refurbishing]}”. It is now “${STAGES[d.status]}”.`) || null,
  },
  {
    key: "certify", kind: "certify", title: "Certify inspection",
    description: "Certify your inspection report for this device. You don’t need to hold the device.",
    roles: ["Inspector"],
    blocked: (d) => (d.status !== STATUS.Refurbishing && `Inspections can be certified only while the device is “${STAGES[STATUS.Refurbishing]}”. It is now “${STAGES[d.status]}”.`) || null,
  },
  {
    key: "inspected", kind: "status", to: STATUS.Inspected, title: "Mark inspected",
    description: "Records that the device passed inspection. Needs a certified inspection from an inspector first.",
    roles: ["Refurbisher"],
    blocked: statusRule(STATUS.Inspected),
  },
  {
    key: "forSale", kind: "status", to: STATUS.AvailableForSale, title: "List for sale",
    description: "Records that the device is available for buyers.",
    roles: ["Retailer"],
    blocked: statusRule(STATUS.AvailableForSale),
  },
  {
    // Ownership.sellDevice also marks the device Sold, so selling to a buyer is the usual way. Mark sold is for a sale
    // whose buyer is not known yet; the buyer can then still be recorded with Sell to a buyer.
    key: "sell", kind: "sell", title: "Sell to a buyer",
    description: "Records the sale and makes the buyer the device’s owner. The device is marked as sold at the same time.",
    roles: ["Retailer"],
    blocked: (d, me) =>
      (d.owner && "This device has already been sold to a buyer.") ||
      (!same(d.holder, me) && NOT_HOLDER) ||
      (d.status !== STATUS.AvailableForSale && d.status !== STATUS.Sold && `List the device for sale first. It is now “${STAGES[d.status]}”.`) ||
      null,
  },
  {
    key: "sold", kind: "status", to: STATUS.Sold, title: "Mark sold",
    description: "Marks the device as sold without naming a buyer. Use this only if the buyer isn’t known yet: you can record them afterwards with “Sell to a buyer”.",
    roles: ["Retailer"],
    blocked: statusRule(STATUS.Sold),
  },
  {
    key: "transferOwnership", kind: "transferOwnership", title: "Transfer ownership",
    description: "You own this device. Pass it to its new owner, for example after a resale or as a gift.",
    // Buyers have no role, so this follows ownership, not role.
    roles: [],
    show: (d, me) => same(d.owner, me),
    blocked: () => null,
  },
];

export function actionsFor(device, me, role) {
  return ACTIONS.filter((a) => a.roles.includes(role) || a.show?.(device, me, role)).map((a) => ({ ...a, reason: a.blocked(device, me) }));
}

// One line under "You're signed in as …" saying what this role does on the page.
export const ROLE_SUMMARY = {
  Manufacturer: "Register new devices, mark them as shipped and hand them to the next company.",
  Distributor: "Mark devices as in transit and hand them to the next company.",
  Refurbisher: "Start refurbishing, log repairs, mark devices as inspected and hand them on.",
  Inspector: "Certify inspection reports for devices that are being refurbished.",
  Retailer: "List devices for sale, sell them to buyers and hand them on.",
};

export { same as sameAddress };
