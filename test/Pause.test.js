// The pause switch on the full DeviceTrail contract: every function that records something
// on a device must stop while paused, reads must keep working, and unpausing restores everything.

const { expect } = require("chai");
const { ethers } = require("hardhat");

const Role = { None: 0, Manufacturer: 1, Distributor: 2, Refurbisher: 3, Inspector: 4, Retailer: 5 };
const Status = { Registered: 0, InTransit: 1, Refurbishing: 2, Inspected: 3, AvailableForSale: 4, Sold: 5 };
const ID = "LAPTOP-SN-001";
const HASH = ethers.id("inspection report");

describe("DeviceTrail pause switch", function () {
  let trail, admin, manufacturer, distributor, refurbisher, inspector, retailer, buyer;

  beforeEach(async function () {
    [admin, manufacturer, distributor, refurbisher, inspector, retailer, buyer] = await ethers.getSigners();
    trail = await (await ethers.getContractFactory("DeviceTrail")).deploy();
    await trail.assignRole(manufacturer.address, Role.Manufacturer);
    await trail.assignRole(distributor.address, Role.Distributor);
    await trail.assignRole(refurbisher.address, Role.Refurbisher);
    await trail.assignRole(inspector.address, Role.Inspector);
    await trail.assignRole(retailer.address, Role.Retailer);
    await trail.connect(manufacturer).registerProduct(ID, "ThinkPad X1");
  });

  it("blocks every write function while paused", async function () {
    await trail.pause();
    const calls = {
      registerProduct: trail.connect(manufacturer).registerProduct("LAPTOP-SN-002", "ThinkPad X1"),
      transferCustody: trail.connect(manufacturer).transferCustody(ID, distributor.address),
      updateStatus: trail.connect(manufacturer).updateStatus(ID, Status.InTransit),
      addRepairRecord: trail.connect(refurbisher).addRepairRecord(ID, "Replaced battery"),
      certifyInspection: trail.connect(inspector).certifyInspection(ID, HASH),
      certifyInspectionWithReport: trail.connect(inspector).certifyInspectionWithReport(ID, HASH, "bafyexamplecid"),
      sellDevice: trail.connect(retailer).sellDevice(ID, buyer.address),
      transferOwnership: trail.connect(buyer).transferOwnership(ID, admin.address),
    };
    for (const [name, call] of Object.entries(calls)) {
      await expect(call, name).to.be.revertedWith("Contract is paused");
    }
  });

  it("keeps reads working while paused", async function () {
    await trail.pause();
    const p = await trail.getProduct(ID);
    expect(p.model).to.equal("ThinkPad X1");
    expect(p.currentCustodian).to.equal(manufacturer.address);
    expect(await trail.getRole(manufacturer.address)).to.equal(Role.Manufacturer);
  });

  it("lets records be added again after unpause", async function () {
    await trail.pause();
    await trail.unpause();
    await expect(trail.connect(manufacturer).transferCustody(ID, distributor.address))
      .to.emit(trail, "CustodyTransferred")
      .withArgs(ID, manufacturer.address, distributor.address);
  });

  it("a revoked manufacturer can no longer register devices", async function () {
    await trail.revokeRole(manufacturer.address);
    await expect(trail.connect(manufacturer).registerProduct("LAPTOP-SN-002", "ThinkPad X1")).to.be.revertedWith(
      "Caller has the wrong role"
    );
    // The device it registered before is still on record.
    expect((await trail.getProduct(ID)).exists).to.equal(true);
  });
});
