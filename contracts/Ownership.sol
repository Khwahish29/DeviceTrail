// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./ProductRegistration.sol";

// Ownership module: records who bought a device and lets that owner pass it on, so the
// device's history keeps going after resale. The final contract inherits this.
//
// Buyers are ordinary addresses: they need no role. Before the sale a device is held by
// stakeholders (custody); from the sale on it belongs to an owner, and only the current
// owner can hand it to the next one. The owner is also recorded as the custodian, so
// getProduct always shows who has the device.
//
// Products live in the registration module's shared storage and are read with _load()
// (see docs/PRODUCT_REGISTRATION.md).
abstract contract Ownership is ProductRegistration {
    // Keyed by _key(productId). Zero until the device is sold to a buyer.
    mapping(bytes32 => address) private owners;

    // from is the Retailer for the first sale, then the previous owner for each resale.
    event OwnershipTransferred(string productId, address from, address to);

    // The Retailer holding the device sells it to a buyer. Works from AvailableForSale
    // (the device becomes Sold here) or from Sold when the sale was recorded with
    // updateStatus and no buyer yet.
    function sellDevice(string calldata productId, address buyer) external whenNotPaused onlyRole(Role.Retailer) {
        Product storage p = _load(productId);
        require(msg.sender == p.currentCustodian, "Only the current custodian");
        bytes32 key = _key(productId);
        require(owners[key] == address(0), "Already sold to a buyer");
        require(buyer != address(0), "Zero address");
        require(buyer != msg.sender, "Buyer is the seller");

        if (p.status == Status.AvailableForSale) {
            p.status = Status.Sold;
            emit StatusUpdated(productId, Status.Sold);
        } else {
            require(p.status == Status.Sold, "Product is not for sale");
        }

        owners[key] = buyer;
        p.currentCustodian = buyer;
        emit OwnershipTransferred(productId, msg.sender, buyer);
    }

    // The current owner hands the device to a new owner (a private resale or a gift).
    function transferOwnership(string calldata productId, address newOwner) external whenNotPaused {
        Product storage p = _load(productId);
        bytes32 key = _key(productId);
        address current = owners[key];
        require(current != address(0), "Device has no owner yet");
        require(msg.sender == current, "Only the current owner");
        require(newOwner != address(0), "Zero address");
        require(newOwner != current, "Already the owner");

        owners[key] = newOwner;
        p.currentCustodian = newOwner;
        emit OwnershipTransferred(productId, current, newOwner);
    }

    // Current owner, or the zero address if the device has not been sold to a buyer yet.
    function getOwner(string calldata productId) external view returns (address) {
        _load(productId);
        return owners[_key(productId)];
    }
}
