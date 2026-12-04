// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./ProductRegistration.sol";

// Recall and flagging module: warns buyers about a device that should not be trusted.
// The final contract inherits this.
//
//   - A Manufacturer can recall a device (for example a faulty battery batch).
//   - An Inspector can flag a device as Stolen or Defective.
//   - The admin can clear a flag that was raised by mistake.
//
// A flag is kept apart from the lifecycle status: a recalled device keeps its stage
// (Registered ... Sold), and the report simply shows a warning next to it. It never blocks
// custody or ownership changes, so the history stays complete. Setting or clearing a flag
// is recorded in an event, so the full flag history can be read from the chain.
//
// Products live in the registration module's shared storage and are read with _load()
// (see docs/PRODUCT_REGISTRATION.md).
abstract contract RecallFlagging is ProductRegistration {
    enum Flag { None, Recalled, Stolen, Defective }

    struct FlagRecord {
        Flag kind;
        string reason;
        address by;
        uint256 timestamp;
    }

    // Keyed by _key(productId). Flag.None until a device is recalled or flagged.
    mapping(bytes32 => FlagRecord) private flags;

    event DeviceRecalled(string productId, address indexed by, string reason);
    event DeviceFlagged(string productId, address indexed by, Flag kind, string reason);
    event FlagCleared(string productId, address indexed by, Flag previousKind);

    // A manufacturer recalls a device. The reason is a short note shown on the report.
    function recallDevice(string calldata productId, string calldata reason)
        external
        whenNotPaused
        onlyRole(Role.Manufacturer)
    {
        _load(productId);
        bytes32 key = _key(productId);
        require(flags[key].kind == Flag.None, "Device already flagged");

        flags[key] = FlagRecord(Flag.Recalled, reason, msg.sender, block.timestamp);
        emit DeviceRecalled(productId, msg.sender, reason);
    }

    // An inspector flags a device as Stolen or Defective.
    function flagDevice(string calldata productId, Flag kind, string calldata reason)
        external
        whenNotPaused
        onlyRole(Role.Inspector)
    {
        _load(productId);
        require(kind == Flag.Stolen || kind == Flag.Defective, "Invalid flag");
        bytes32 key = _key(productId);
        require(flags[key].kind == Flag.None, "Device already flagged");

        flags[key] = FlagRecord(kind, reason, msg.sender, block.timestamp);
        emit DeviceFlagged(productId, msg.sender, kind, reason);
    }

    // The admin removes a flag, for example when a stolen device is recovered or a flag was a mistake.
    // Allowed while paused, like role management, so the admin can fix records during an emergency.
    function clearFlag(string calldata productId) external onlyAdmin {
        _load(productId);
        bytes32 key = _key(productId);
        Flag previous = flags[key].kind;
        require(previous != Flag.None, "Device is not flagged");

        delete flags[key];
        emit FlagCleared(productId, msg.sender, previous);
    }

    // Flag.None (and empty values) when the device is clean.
    function getFlag(string calldata productId) external view returns (FlagRecord memory) {
        _load(productId);
        return flags[_key(productId)];
    }

    function isFlagged(string calldata productId) external view returns (bool) {
        _load(productId);
        return flags[_key(productId)].kind != Flag.None;
    }
}
