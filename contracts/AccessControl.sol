// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./DeviceTrail.sol";

// Roles module: who is allowed to do what, and the admin's emergency pause switch.
// The final contract inherits this.
abstract contract AccessControl is IDeviceTrail {
    address public admin;
    mapping(address => Role) private roles;

    // While true, every function that records something on a device reverts.
    // Reads still work, and the admin can still manage roles (for example to revoke
    // a compromised account) before unpausing.
    bool public paused;

    event RoleRevoked(address indexed stakeholder, Role previousRole);
    event Paused(address indexed by);
    event Unpaused(address indexed by);

    constructor() {
        admin = msg.sender;
    }

    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin");
        _;
    }

    modifier onlyRole(Role required) {
        require(roles[msg.sender] == required, "Caller has the wrong role");
        _;
    }

    // Put on every function that changes a device's record.
    modifier whenNotPaused() {
        require(!paused, "Contract is paused");
        _;
    }

    function assignRole(address stakeholder, Role role) external onlyAdmin {
        require(stakeholder != address(0), "Zero address");
        roles[stakeholder] = role;
        emit RoleAssigned(stakeholder, role);
    }

    // Takes away a stakeholder's role, for example when a partner leaves or a key is lost.
    // Their past records stay on the chain; they just cannot add new ones.
    function revokeRole(address stakeholder) external onlyAdmin {
        Role previous = roles[stakeholder];
        require(previous != Role.None, "No role to revoke");
        roles[stakeholder] = Role.None;
        emit RoleRevoked(stakeholder, previous);
    }

    function getRole(address stakeholder) public view returns (Role) {
        return roles[stakeholder];
    }

    function pause() external onlyAdmin {
        require(!paused, "Already paused");
        paused = true;
        emit Paused(msg.sender);
    }

    function unpause() external onlyAdmin {
        require(paused, "Not paused");
        paused = false;
        emit Unpaused(msg.sender);
    }
}
