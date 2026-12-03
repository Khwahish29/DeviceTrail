// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "../Ownership.sol";

// Test-only: lets the ownership module be tested on its own.
// registerProduct, getProduct and the role functions come from the real modules.
contract OwnershipMock is Ownership {
    // Stand-ins for transferCustody and updateStatus: write straight to shared storage.
    function setCustodian(string calldata productId, address custodian) external {
        _load(productId).currentCustodian = custodian;
    }

    function setStatus(string calldata productId, Status status) external {
        _load(productId).status = status;
    }

    // Owned by other modules; stubbed so this contract can be deployed.
    function transferCustody(string calldata, address) external pure {}
    function updateStatus(string calldata, Status) external pure {}
    function addRepairRecord(string calldata, string calldata) external pure {}
    function certifyInspection(string calldata, bytes32) external pure {}
}
