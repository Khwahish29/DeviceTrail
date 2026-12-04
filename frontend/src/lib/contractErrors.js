// Turns wallet and contract failures into plain sentences. Kept free of browser APIs so it can be tested from Node.

// Every place ethers may put the contract's message, joined into one string.
function errorText(err) {
  return [err?.reason, err?.revert?.args?.[0], err?.info?.error?.message, err?.error?.message, err?.shortMessage, err?.message]
    .filter(Boolean)
    .join(" | ");
}

// The contract's own message, for example "Caller has the wrong role".
export function revertReason(err) {
  const parts = [err?.reason, err?.revert?.args?.[0], err?.info?.error?.message, err?.shortMessage, err?.message].filter(Boolean);
  const fromText = parts.join(" | ").match(/reason string '([^']*)'/);
  return fromText ? fromText[1] : parts[0] || "The call failed";
}

// Every require() message in contracts/, copied exactly, with what to tell the partner.
// ctx: { id } the device ID, { verb } what the partner was doing in a few words ("hand it over", "change its stage").
const MESSAGES = [
  ["Product not found", ({ id }) => `There is no device with the ID “${id}”. Check the ID for typos.`],
  ["Product already registered", ({ id }) => `A device with the ID “${id}” is already registered. Use a different device ID.`],
  ["Empty product ID", () => "The device ID is empty. Enter an ID and try again."],
  ["Caller has the wrong role", ({ verb }) => `Your partner role isn’t allowed to ${verb || "do this"}.`],
  ["Caller has no role", () => "This account has no partner role, so it can’t change device records. Ask the DeviceTrail administrator for one."],
  ["Only the current custodian", ({ verb }) => `You don’t hold this device right now, so you can’t ${verb || "do this"}.`],
  ["Device is sold", () => "This device is sold, so it can’t be handed to another company. After a sale, only its owner can pass it on."],
  ["Already the custodian", () => "That account already holds this device. Choose a different recipient."],
  ["Recipient has no role", () => "That account has no partner role, so it can’t receive devices. Check the address."],
  ["Zero address", () => "That address is empty (all zeros). Enter a real account address."],
  ["Invalid status transition", () => "A device moves through its stages one at a time, in order. This isn’t the next stage for this device."],
  ["No certified inspection", () => "An inspector must certify this device’s inspection before it can be marked as inspected."],
  ["Product is not being refurbished", () => "This can only be done while the device is being refurbished."],
  ["Empty repair description", () => "Describe the repair before saving it."],
  ["Empty report hash", () => "The report file’s fingerprint is empty. Choose the report file again."],
  ["Report already certified", () => "This exact report file has already been certified, for this or another device. Each inspection needs its own report."],
  ["Empty report CID", () => "The report’s IPFS address is empty. Try again, or certify by fingerprint only."],
  ["Report CID too long", () => "The report’s IPFS address is too long (over 100 characters). Check it and try again."],
  ["Already sold to a buyer", () => "This device has already been sold to a buyer."],
  ["Buyer is the seller", () => "You can’t sell a device to your own account. Enter the buyer’s address."],
  ["Product is not for sale", () => "List the device for sale before selling it."],
  ["Device has no owner yet", () => "This device hasn’t been sold to a buyer yet, so it has no owner to pass it on."],
  ["Only the current owner", () => "Only the device’s current owner can pass it to a new owner."],
  ["Already the owner", () => "That account already owns this device. Enter the new owner’s address."],
  ["Only admin", () => "Only the DeviceTrail administrator can do this."],
  // contracts/AccessControl.sol: the admin's emergency pause.
  ["Contract is paused", () => "DeviceTrail is paused by its administrator, so no changes can be saved right now. Try again later."],
  // contracts/RecallFlagging.sol
  ["Device already flagged", () => "This device is already recalled or flagged."],
  ["Device is not flagged", () => "This device has no recall or flag to clear."],
  ["Invalid flag", () => "A device can only be flagged as stolen or defective."],
];

// { kind: "info" | "warn" | "err", text, reason? }. reason (the raw message) is set only when it should go to the
// footer's technical details: for unknown errors.
export function explainError(err, ctx = {}) {
  if (err?.code === "ACTION_REJECTED") return { kind: "info", text: "You cancelled in your wallet, so nothing was saved." };
  const text = errorText(err);
  for (const [message, say] of MESSAGES) {
    if (text.includes(message)) return { kind: "warn", text: say(ctx), contract: message };
  }
  if (err?.code === "INSUFFICIENT_FUNDS" || /insufficient funds/i.test(text)) {
    return { kind: "warn", text: "This account doesn’t have enough test ETH to pay the network fee. Get some from a faucet, then try again." };
  }
  if (err?.code === "NETWORK_ERROR" || /failed to fetch|network error|could not detect network/i.test(text)) {
    return { kind: "err", text: "We couldn’t reach the network. Check your connection and try again.", reason: revertReason(err) };
  }
  return { kind: "err", text: "We couldn’t save this change. Please try again. If it keeps happening, see Technical details at the bottom of the page.", reason: revertReason(err) };
}
