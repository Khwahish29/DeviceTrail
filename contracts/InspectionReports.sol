// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./RepairInspection.sol";

// IPFS report storage: an Inspector can store where the inspection report file lives on IPFS,
// next to its hash, so a report page can fetch the file and check it without the buyer
// having to be given a copy. The final contract inherits this.
//
// The hash stays the proof. A CID only says where to find the file: a page fetches the file
// from any IPFS gateway, computes its sha256 and compares it with the certified hash, so a
// gateway that returns the wrong file is caught (docs/IPFS_REPORTS.md).
//
// certifyInspectionWithReport runs exactly the same checks as certifyInspection and records
// the same inspection, so isInspected, verifyInspectionReport and the lifecycle rules work
// unchanged. The plain certifyInspection still works for reports that are not on IPFS.
abstract contract InspectionReports is RepairInspection {
    // Longest CID accepted. A CIDv0 is 46 characters and a sha256 CIDv1 in base32 is 59;
    // the limit leaves room for other encodings while stopping arbitrary data.
    uint256 public constant MAX_CID_LENGTH = 100;

    // Keyed by report hash. A hash can be certified only once across all products, so it
    // identifies one inspection on one product.
    mapping(bytes32 => string) private reportCids;

    event InspectionReportStored(string productId, bytes32 reportHash, string cid);

    // Certify an inspection and store the report's IPFS CID with it. Emits InspectionCertified
    // (as certifyInspection does) and then InspectionReportStored.
    function certifyInspectionWithReport(string calldata productId, bytes32 reportHash, string calldata cid)
        external
        whenNotPaused
        onlyRole(Role.Inspector)
    {
        _certifyInspection(productId, reportHash);
        uint256 len = bytes(cid).length;
        require(len > 0, "Empty report CID");
        require(len <= MAX_CID_LENGTH, "Report CID too long");

        reportCids[reportHash] = cid;
        emit InspectionReportStored(productId, reportHash, cid);
    }

    // The CID stored for this report of this product, or "" if the report was certified
    // without one or was not certified for this product.
    function getReportCid(string calldata productId, bytes32 reportHash) external view returns (string memory) {
        _load(productId);
        if (!_hasReport(productId, reportHash)) return "";
        return reportCids[reportHash];
    }
}
