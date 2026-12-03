const { expect } = require("chai");
const { ethers } = require("hardhat");

const Role = { None: 0, Manufacturer: 1, Distributor: 2, Refurbisher: 3, Inspector: 4, Retailer: 5 };
const Status = { Registered: 0, InTransit: 1, Refurbishing: 2, Inspected: 3, AvailableForSale: 4, Sold: 5 };
const ID = "LAPTOP-SN-001";
const OTHER = "LAPTOP-SN-002";

// sha256 of the report bytes, as bytes32.
const reportHash = (text) => ethers.sha256(ethers.toUtf8Bytes(text));

// Real CIDs of the shape IPFS produces: CIDv1 (base32, 59 characters) and CIDv0 (46 characters).
const CID_V1 = "bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku";
const CID_V0 = "QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG";

describe("InspectionReports", function () {
  let mock, admin, manufacturer, refurbisher, inspector, outsider;
  const H = reportHash("report one");

  beforeEach(async function () {
    [admin, manufacturer, refurbisher, inspector, outsider] = await ethers.getSigners();
    mock = await (await ethers.getContractFactory("InspectionReportsMock")).deploy();
    await mock.assignRole(manufacturer.address, Role.Manufacturer);
    await mock.assignRole(refurbisher.address, Role.Refurbisher);
    await mock.assignRole(inspector.address, Role.Inspector);

    // Two devices, both with the refurbisher and being refurbished.
    for (const id of [ID, OTHER]) {
      await mock.connect(manufacturer).registerProduct(id, "ThinkPad X1");
      await mock.setCustodian(id, refurbisher.address);
      await mock.setStatus(id, Status.Refurbishing);
    }
  });

  describe("certifyInspectionWithReport", function () {
    it("records the inspection and emits InspectionCertified then InspectionReportStored", async function () {
      const tx = mock.connect(inspector).certifyInspectionWithReport(ID, H, CID_V1);
      await expect(tx).to.emit(mock, "InspectionCertified").withArgs(ID, inspector.address, H);
      await expect(tx).to.emit(mock, "InspectionReportStored").withArgs(ID, H, CID_V1);

      const [r] = await mock.getInspections(ID);
      expect(r.reportHash).to.equal(H);
      expect(r.inspector).to.equal(inspector.address);
    });

    it("stores the CID next to the hash", async function () {
      await mock.connect(inspector).certifyInspectionWithReport(ID, H, CID_V1);
      expect(await mock.getReportCid(ID, H)).to.equal(CID_V1);
    });

    it("accepts a CIDv0 too", async function () {
      await mock.connect(inspector).certifyInspectionWithReport(ID, H, CID_V0);
      expect(await mock.getReportCid(ID, H)).to.equal(CID_V0);
    });

    it("counts as a certified inspection for isInspected and verifyInspectionReport", async function () {
      await mock.connect(inspector).certifyInspectionWithReport(ID, H, CID_V1);
      expect(await mock.isInspected(ID)).to.equal(true);
      expect(await mock.verifyInspectionReport(ID, H)).to.equal(true);
    });

    it("keeps a separate CID for each inspection of a device", async function () {
      const H2 = reportHash("re-inspection");
      await mock.connect(inspector).certifyInspectionWithReport(ID, H, CID_V1);
      await mock.connect(inspector).certifyInspectionWithReport(ID, H2, CID_V0);
      expect(await mock.getReportCid(ID, H)).to.equal(CID_V1);
      expect(await mock.getReportCid(ID, H2)).to.equal(CID_V0);
      expect(await mock.getInspections(ID)).to.have.length(2);
    });

    it("does not change the product's status or custodian", async function () {
      await mock.connect(inspector).certifyInspectionWithReport(ID, H, CID_V1);
      const p = await mock.getProduct(ID);
      expect(p.status).to.equal(Status.Refurbishing);
      expect(p.currentCustodian).to.equal(refurbisher.address);
    });

    it("accepts a CID of exactly the maximum length", async function () {
      const cid = "b".repeat(Number(await mock.MAX_CID_LENGTH()));
      await mock.connect(inspector).certifyInspectionWithReport(ID, H, cid);
      expect(await mock.getReportCid(ID, H)).to.equal(cid);
    });
  });

  describe("certifyInspectionWithReport refusals", function () {
    it("rejects a caller who is not an Inspector", async function () {
      for (const signer of [refurbisher, manufacturer, outsider, admin]) {
        await expect(mock.connect(signer).certifyInspectionWithReport(ID, H, CID_V1)).to.be.revertedWith(
          "Caller has the wrong role"
        );
      }
    });

    it("rejects an unknown product", async function () {
      await expect(mock.connect(inspector).certifyInspectionWithReport("NOPE", H, CID_V1)).to.be.revertedWith(
        "Product not found"
      );
    });

    it("rejects a product that is not being refurbished", async function () {
      for (const s of [Status.Registered, Status.InTransit, Status.Inspected, Status.AvailableForSale, Status.Sold]) {
        await mock.setStatus(ID, s);
        await expect(mock.connect(inspector).certifyInspectionWithReport(ID, H, CID_V1)).to.be.revertedWith(
          "Product is not being refurbished"
        );
      }
    });

    it("rejects an empty report hash", async function () {
      await expect(mock.connect(inspector).certifyInspectionWithReport(ID, ethers.ZeroHash, CID_V1)).to.be.revertedWith(
        "Empty report hash"
      );
    });

    it("rejects an empty CID", async function () {
      await expect(mock.connect(inspector).certifyInspectionWithReport(ID, H, "")).to.be.revertedWith("Empty report CID");
    });

    it("rejects a CID longer than the maximum", async function () {
      const cid = "b".repeat(Number(await mock.MAX_CID_LENGTH()) + 1);
      await expect(mock.connect(inspector).certifyInspectionWithReport(ID, H, cid)).to.be.revertedWith(
        "Report CID too long"
      );
    });

    it("rejects a report that was already certified, with or without a CID", async function () {
      await mock.connect(inspector).certifyInspectionWithReport(ID, H, CID_V1);
      await expect(mock.connect(inspector).certifyInspectionWithReport(ID, H, CID_V0)).to.be.revertedWith(
        "Report already certified"
      );
      await expect(mock.connect(inspector).certifyInspection(ID, H)).to.be.revertedWith("Report already certified");

      const H2 = reportHash("report two");
      await mock.connect(inspector).certifyInspection(ID, H2);
      await expect(mock.connect(inspector).certifyInspectionWithReport(ID, H2, CID_V1)).to.be.revertedWith(
        "Report already certified"
      );
    });

    it("rejects reusing a report on another device", async function () {
      await mock.connect(inspector).certifyInspectionWithReport(ID, H, CID_V1);
      await expect(mock.connect(inspector).certifyInspectionWithReport(OTHER, H, CID_V1)).to.be.revertedWith(
        "Report already certified"
      );
    });

    it("records nothing when the CID is refused, so the report can still be certified", async function () {
      await expect(mock.connect(inspector).certifyInspectionWithReport(ID, H, "")).to.be.reverted;
      expect(await mock.isInspected(ID)).to.equal(false);
      await mock.connect(inspector).certifyInspectionWithReport(ID, H, CID_V1);
      expect(await mock.getReportCid(ID, H)).to.equal(CID_V1);
    });
  });

  describe("getReportCid", function () {
    it("returns an empty string for a report certified without a CID", async function () {
      await mock.connect(inspector).certifyInspection(ID, H);
      expect(await mock.getReportCid(ID, H)).to.equal("");
    });

    it("returns an empty string for a hash that was never certified", async function () {
      expect(await mock.getReportCid(ID, reportHash("never certified"))).to.equal("");
    });

    it("returns an empty string when the report belongs to another device", async function () {
      await mock.connect(inspector).certifyInspectionWithReport(ID, H, CID_V1);
      expect(await mock.getReportCid(OTHER, H)).to.equal("");
    });

    it("rejects an unknown product", async function () {
      await expect(mock.getReportCid("NOPE", H)).to.be.revertedWith("Product not found");
    });

    it("needs no role", async function () {
      await mock.connect(inspector).certifyInspectionWithReport(ID, H, CID_V1);
      expect(await mock.connect(outsider).getReportCid(ID, H)).to.equal(CID_V1);
    });
  });

  describe("in the full DeviceTrail contract", function () {
    it("lets the device move to Inspected after a certification with a CID", async function () {
      const trail = await (await ethers.getContractFactory("DeviceTrail")).deploy();
      const [, m, d, r, i] = await ethers.getSigners();
      await trail.assignRole(m.address, Role.Manufacturer);
      await trail.assignRole(d.address, Role.Distributor);
      await trail.assignRole(r.address, Role.Refurbisher);
      await trail.assignRole(i.address, Role.Inspector);

      await trail.connect(m).registerProduct(ID, "ThinkPad X1");
      await trail.connect(m).updateStatus(ID, Status.InTransit);
      await trail.connect(m).transferCustody(ID, d.address);
      await trail.connect(d).transferCustody(ID, r.address);
      await trail.connect(r).updateStatus(ID, Status.Refurbishing);

      await expect(trail.connect(r).updateStatus(ID, Status.Inspected)).to.be.revertedWith("No certified inspection");
      await trail.connect(i).certifyInspectionWithReport(ID, H, CID_V1);
      await trail.connect(r).updateStatus(ID, Status.Inspected);

      expect((await trail.getProduct(ID)).status).to.equal(Status.Inspected);
      expect(await trail.getReportCid(ID, H)).to.equal(CID_V1);
    });
  });
});
