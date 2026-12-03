// Plain-language wording for buyers. Index order matches the Status enum in IDeviceTrail.
export const STAGES = ["Registered", "In transit", "Being refurbished", "Inspected", "Available for sale", "Sold"];

// Badge tone per stage: in progress is amber, ready for sale is green, the two ends are neutral.
export const STAGE_TONE = ["", "warn", "warn", "ok", "ok", ""];

export const HOLDER_FALLBACK = "Unlisted holder";

// Buyers have no role, so after the sale the device is shown as belonging to a private owner.
export const OWNER_LABEL = "Private owner";

// Warning shown at the top of a report when a device is recalled or flagged. Index matches the Flag enum
// (0 = no flag). `who` says who raised it, so the buyer knows how much weight it carries.
export const FLAG_WARNINGS = [
  null,
  { title: "Recalled by the manufacturer", advice: "Do not buy or use this device until the manufacturer confirms the problem is fixed.", who: "manufacturer" },
  { title: "Reported stolen", advice: "Do not buy this device. If you have it, contact the seller or the police.", who: "inspector" },
  { title: "Reported defective", advice: "An inspector found a problem with this device. Do not buy it until the seller explains and fixes it.", who: "inspector" },
];
