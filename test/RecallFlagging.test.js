// Recall and flagging on the full DeviceTrail contract: a manufacturer recalls, an inspector
// flags as stolen or defective, the admin clears, and a flag never blocks the device's history.

const { expect } = require("chai");
const { ethers } = require("hardhat");

const Role = { None: 0, Manufacturer: 1, Distributor: 2, Refurbisher: 3, Inspector: 4, Retailer: 5 };
const Flag = { None: 0, Recalled: 1, Stolen: 2, Defective: 3 };
const ID = "LAPTOP-SN-001";

describe("RecallFlagging", function () {
  let trail, admin, manufacturer, manufacturer2, distributor, inspector, retailer, outsider;

  beforeEach(async function () {
    [admin, manufacturer, manufacturer2, distributor, inspector, retailer, outsider] = await ethers.getSigners();
    trail = await (await ethers.getContractFactory("DeviceTrail")).deploy();
    await trail.assignRole(manufacturer.address, Role.Manufacturer);
    await trail.assignRole(manufacturer2.address, Role.Manufacturer);
    await trail.assignRole(distributor.address, Role.Distributor);
    await trail.assignRole(inspector.address, Role.Inspector);
    await trail.assignRole(retailer.address, Role.Retailer);
    await trail.connect(manufacturer).registerProduct(ID, "ThinkPad X1");
  });

  describe("a clean device", function () {
    it("has no flag", async function () {
      const f = await trail.getFlag(ID);
      expect(f.kind).to.equal(Flag.None);
      expect(f.reason).to.equal("");
      expect(f.by).to.equal(ethers.ZeroAddress);
      expect(f.timestamp).to.equal(0);
      expect(await trail.isFlagged(ID)).to.equal(false);
    });

    it("reverts the reads for an unknown device", async function () {
      await expect(trail.getFlag("NOPE")).to.be.revertedWith("Product not found");
      await expect(trail.isFlagged("NOPE")).to.be.revertedWith("Product not found");
    });
  });

  describe("recallDevice", function () {
    it("lets a manufacturer recall and records who, why and when", async function () {
      await expect(trail.connect(manufacturer).recallDevice(ID, "Faulty battery batch"))
        .to.emit(trail, "DeviceRecalled")
        .withArgs(ID, manufacturer.address, "Faulty battery batch");
      const f = await trail.getFlag(ID);
      expect(f.kind).to.equal(Flag.Recalled);
      expect(f.reason).to.equal("Faulty battery batch");
      expect(f.by).to.equal(manufacturer.address);
      expect(f.timestamp).to.be.gt(0);
      expect(await trail.isFlagged(ID)).to.equal(true);
    });

    it("lets any manufacturer recall, not only the one that registered the device", async function () {
      await trail.connect(manufacturer2).recallDevice(ID, "Recall");
      expect((await trail.getFlag(ID)).by).to.equal(manufacturer2.address);
    });

    it("rejects every other role, the admin and strangers", async function () {
      for (const who of [distributor, inspector, retailer, admin, outsider]) {
        await expect(trail.connect(who).recallDevice(ID, "x")).to.be.revertedWith("Caller has the wrong role");
      }
    });

    it("rejects an unknown device", async function () {
      await expect(trail.connect(manufacturer).recallDevice("NOPE", "x")).to.be.revertedWith("Product not found");
    });

    it("rejects a device that is already flagged", async function () {
      await trail.connect(manufacturer).recallDevice(ID, "first");
      await expect(trail.connect(manufacturer).recallDevice(ID, "second")).to.be.revertedWith("Device already flagged");
      await trail.clearFlag(ID);
      await trail.connect(inspector).flagDevice(ID, Flag.Stolen, "stolen");
      await expect(trail.connect(manufacturer).recallDevice(ID, "again")).to.be.revertedWith("Device already flagged");
    });

    it("accepts an empty reason", async function () {
      await trail.connect(manufacturer).recallDevice(ID, "");
      expect((await trail.getFlag(ID)).kind).to.equal(Flag.Recalled);
    });
  });

  describe("flagDevice", function () {
    for (const [name, kind] of [["Stolen", Flag.Stolen], ["Defective", Flag.Defective]]) {
      it(`lets an inspector flag a device as ${name}`, async function () {
        await expect(trail.connect(inspector).flagDevice(ID, kind, "Reported by owner"))
          .to.emit(trail, "DeviceFlagged")
          .withArgs(ID, inspector.address, kind, "Reported by owner");
        const f = await trail.getFlag(ID);
        expect(f.kind).to.equal(kind);
        expect(f.reason).to.equal("Reported by owner");
        expect(f.by).to.equal(inspector.address);
        expect(await trail.isFlagged(ID)).to.equal(true);
      });
    }

    it("only accepts Stolen or Defective", async function () {
      await expect(trail.connect(inspector).flagDevice(ID, Flag.None, "x")).to.be.revertedWith("Invalid flag");
      await expect(trail.connect(inspector).flagDevice(ID, Flag.Recalled, "x")).to.be.revertedWith("Invalid flag");
    });

    it("rejects every other role, the admin and strangers", async function () {
      for (const who of [manufacturer, distributor, retailer, admin, outsider]) {
        await expect(trail.connect(who).flagDevice(ID, Flag.Stolen, "x")).to.be.revertedWith("Caller has the wrong role");
      }
    });

    it("rejects an unknown device", async function () {
      await expect(trail.connect(inspector).flagDevice("NOPE", Flag.Stolen, "x")).to.be.revertedWith("Product not found");
    });

    it("rejects a device that is already flagged", async function () {
      await trail.connect(inspector).flagDevice(ID, Flag.Defective, "first");
      await expect(trail.connect(inspector).flagDevice(ID, Flag.Stolen, "second")).to.be.revertedWith("Device already flagged");
      expect((await trail.getFlag(ID)).kind).to.equal(Flag.Defective);
    });
  });

  describe("clearFlag", function () {
    beforeEach(async function () {
      await trail.connect(inspector).flagDevice(ID, Flag.Stolen, "Reported stolen");
    });

    it("lets the admin clear a flag", async function () {
      await expect(trail.clearFlag(ID)).to.emit(trail, "FlagCleared").withArgs(ID, admin.address, Flag.Stolen);
      const f = await trail.getFlag(ID);
      expect(f.kind).to.equal(Flag.None);
      expect(f.reason).to.equal("");
      expect(await trail.isFlagged(ID)).to.equal(false);
    });

    it("lets a cleared device be flagged again", async function () {
      await trail.clearFlag(ID);
      await trail.connect(manufacturer).recallDevice(ID, "Recall after recovery");
      expect((await trail.getFlag(ID)).kind).to.equal(Flag.Recalled);
    });

    it("rejects anyone but the admin", async function () {
      for (const who of [manufacturer, inspector, outsider]) {
        await expect(trail.connect(who).clearFlag(ID)).to.be.revertedWith("Only admin");
      }
    });

    it("rejects a device that is not flagged and an unknown device", async function () {
      await trail.clearFlag(ID);
      await expect(trail.clearFlag(ID)).to.be.revertedWith("Device is not flagged");
      await expect(trail.clearFlag("NOPE")).to.be.revertedWith("Product not found");
    });
  });

  describe("pause switch", function () {
    it("blocks recall and flagging while paused, but not reads or clearing", async function () {
      await trail.connect(inspector).flagDevice(ID, Flag.Defective, "x");
      await trail.pause();
      await expect(trail.connect(manufacturer).recallDevice("OTHER", "x")).to.be.revertedWith("Contract is paused");
      await expect(trail.connect(inspector).flagDevice("OTHER", Flag.Stolen, "x")).to.be.revertedWith("Contract is paused");
      expect((await trail.getFlag(ID)).kind).to.equal(Flag.Defective);
      await trail.clearFlag(ID);
      expect(await trail.isFlagged(ID)).to.equal(false);
    });
  });

  describe("history", function () {
    it("keeps a flagged device moving through custody and status", async function () {
      await trail.connect(manufacturer).recallDevice(ID, "Recall");
      await trail.connect(manufacturer).updateStatus(ID, 1); // InTransit
      await trail.connect(manufacturer).transferCustody(ID, distributor.address);
      const p = await trail.getProduct(ID);
      expect(p.status).to.equal(1);
      expect(p.currentCustodian).to.equal(distributor.address);
      expect((await trail.getFlag(ID)).kind).to.equal(Flag.Recalled);
    });

    it("keeps flags separate per device", async function () {
      await trail.connect(manufacturer).registerProduct("LAPTOP-SN-002", "ThinkPad X1");
      await trail.connect(manufacturer).recallDevice(ID, "Recall");
      expect(await trail.isFlagged("LAPTOP-SN-002")).to.equal(false);
    });
  });
});
