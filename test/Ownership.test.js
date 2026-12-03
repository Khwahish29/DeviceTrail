const { expect } = require("chai");
const { ethers } = require("hardhat");

const Role = { None: 0, Manufacturer: 1, Distributor: 2, Refurbisher: 3, Inspector: 4, Retailer: 5 };
const Status = { Registered: 0, InTransit: 1, Refurbishing: 2, Inspected: 3, AvailableForSale: 4, Sold: 5 };
const ID = "LAPTOP-SN-001";

describe("Ownership module", function () {
  let mock, admin, manufacturer, retailer, otherRetailer, buyer, secondBuyer, thirdBuyer;

  beforeEach(async function () {
    [admin, manufacturer, retailer, otherRetailer, buyer, secondBuyer, thirdBuyer] = await ethers.getSigners();
    mock = await (await ethers.getContractFactory("OwnershipMock")).deploy();
    await mock.assignRole(manufacturer.address, Role.Manufacturer);
    await mock.assignRole(retailer.address, Role.Retailer);
    await mock.assignRole(otherRetailer.address, Role.Retailer);
    await mock.connect(manufacturer).registerProduct(ID, "ThinkPad X1");
  });

  // Put the device on a retailer's shelf without walking the whole chain.
  async function onSale(holder = retailer) {
    await mock.setCustodian(ID, holder.address);
    await mock.setStatus(ID, Status.AvailableForSale);
  }

  const product = () => mock.getProduct(ID);

  describe("sellDevice", function () {
    it("sells to a buyer: status Sold, buyer is owner and holder, events emitted", async function () {
      await onSale();
      const tx = mock.connect(retailer).sellDevice(ID, buyer.address);
      await expect(tx).to.emit(mock, "StatusUpdated").withArgs(ID, Status.Sold);
      await expect(tx).to.emit(mock, "OwnershipTransferred").withArgs(ID, retailer.address, buyer.address);

      const p = await product();
      expect(p.status).to.equal(Status.Sold);
      expect(p.currentCustodian).to.equal(buyer.address);
      expect(await mock.getOwner(ID)).to.equal(buyer.address);
    });

    it("records the buyer of a device already marked Sold with updateStatus", async function () {
      await mock.setCustodian(ID, retailer.address);
      await mock.setStatus(ID, Status.Sold);
      const tx = mock.connect(retailer).sellDevice(ID, buyer.address);
      await expect(tx).to.emit(mock, "OwnershipTransferred").withArgs(ID, retailer.address, buyer.address);
      await expect(tx).not.to.emit(mock, "StatusUpdated");
      expect(await mock.getOwner(ID)).to.equal(buyer.address);
    });

    it("lets a buyer with no role own the device", async function () {
      await onSale();
      expect(await mock.getRole(buyer.address)).to.equal(Role.None);
      await mock.connect(retailer).sellDevice(ID, buyer.address);
      expect(await mock.getOwner(ID)).to.equal(buyer.address);
    });

    it("rejects callers without the Retailer role, including the admin and manufacturer", async function () {
      await onSale();
      for (const signer of [admin, manufacturer, buyer]) {
        await expect(mock.connect(signer).sellDevice(ID, buyer.address)).to.be.revertedWith("Caller has the wrong role");
      }
    });

    it("rejects a retailer who does not hold the device", async function () {
      await onSale();
      await expect(mock.connect(otherRetailer).sellDevice(ID, buyer.address)).to.be.revertedWith(
        "Only the current custodian"
      );
    });

    it("rejects a device that is not for sale yet", async function () {
      await mock.setCustodian(ID, retailer.address);
      for (const s of [Status.Registered, Status.InTransit, Status.Refurbishing, Status.Inspected]) {
        await mock.setStatus(ID, s);
        await expect(mock.connect(retailer).sellDevice(ID, buyer.address)).to.be.revertedWith("Product is not for sale");
      }
    });

    it("rejects a second sale of the same device", async function () {
      await onSale();
      await mock.connect(retailer).sellDevice(ID, buyer.address);
      // The buyer now holds it, so even the retailer's own retry fails on custody first.
      await expect(mock.connect(retailer).sellDevice(ID, secondBuyer.address)).to.be.revertedWith(
        "Only the current custodian"
      );
    });

    it("rejects a second sale even if custody was put back on the retailer", async function () {
      await onSale();
      await mock.connect(retailer).sellDevice(ID, buyer.address);
      await mock.setCustodian(ID, retailer.address);
      await expect(mock.connect(retailer).sellDevice(ID, secondBuyer.address)).to.be.revertedWith(
        "Already sold to a buyer"
      );
    });

    it("rejects the zero address and selling to yourself", async function () {
      await onSale();
      await expect(mock.connect(retailer).sellDevice(ID, ethers.ZeroAddress)).to.be.revertedWith("Zero address");
      await expect(mock.connect(retailer).sellDevice(ID, retailer.address)).to.be.revertedWith("Buyer is the seller");
    });

    it("rejects an unknown product", async function () {
      await expect(mock.connect(retailer).sellDevice("NOPE", buyer.address)).to.be.revertedWith("Product not found");
    });

    it("leaves the device unchanged after a rejected sale", async function () {
      await onSale();
      await expect(mock.connect(retailer).sellDevice(ID, ethers.ZeroAddress)).to.be.reverted;
      const p = await product();
      expect(p.status).to.equal(Status.AvailableForSale);
      expect(p.currentCustodian).to.equal(retailer.address);
      expect(await mock.getOwner(ID)).to.equal(ethers.ZeroAddress);
    });
  });

  describe("transferOwnership", function () {
    beforeEach(async function () {
      await onSale();
      await mock.connect(retailer).sellDevice(ID, buyer.address);
    });

    it("moves the device to a new owner and emits OwnershipTransferred", async function () {
      await expect(mock.connect(buyer).transferOwnership(ID, secondBuyer.address))
        .to.emit(mock, "OwnershipTransferred")
        .withArgs(ID, buyer.address, secondBuyer.address);
      expect(await mock.getOwner(ID)).to.equal(secondBuyer.address);
      expect((await product()).currentCustodian).to.equal(secondBuyer.address);
      expect((await product()).status).to.equal(Status.Sold);
    });

    it("keeps the history going through several resales", async function () {
      await mock.connect(buyer).transferOwnership(ID, secondBuyer.address);
      await mock.connect(secondBuyer).transferOwnership(ID, thirdBuyer.address);
      expect(await mock.getOwner(ID)).to.equal(thirdBuyer.address);

      const events = await mock.queryFilter(mock.filters.OwnershipTransferred());
      expect(events.map((e) => [e.args.from, e.args.to])).to.deep.equal([
        [retailer.address, buyer.address],
        [buyer.address, secondBuyer.address],
        [secondBuyer.address, thirdBuyer.address],
      ]);
    });

    it("stops a previous owner once the device has moved on", async function () {
      await mock.connect(buyer).transferOwnership(ID, secondBuyer.address);
      await expect(mock.connect(buyer).transferOwnership(ID, thirdBuyer.address)).to.be.revertedWith(
        "Only the current owner"
      );
    });

    it("rejects anyone but the current owner, including the admin and the retailer", async function () {
      for (const signer of [admin, retailer, manufacturer, secondBuyer]) {
        await expect(mock.connect(signer).transferOwnership(ID, signer.address)).to.be.revertedWith(
          "Only the current owner"
        );
      }
    });

    it("rejects the zero address and transferring to yourself", async function () {
      await expect(mock.connect(buyer).transferOwnership(ID, ethers.ZeroAddress)).to.be.revertedWith("Zero address");
      await expect(mock.connect(buyer).transferOwnership(ID, buyer.address)).to.be.revertedWith("Already the owner");
    });

    it("rejects a device that has never been sold to a buyer", async function () {
      await mock.connect(manufacturer).registerProduct("PHONE-SN-002", "Pixel 8");
      await expect(mock.connect(buyer).transferOwnership("PHONE-SN-002", secondBuyer.address)).to.be.revertedWith(
        "Device has no owner yet"
      );
    });

    it("rejects an unknown product", async function () {
      await expect(mock.connect(buyer).transferOwnership("NOPE", secondBuyer.address)).to.be.revertedWith(
        "Product not found"
      );
    });
  });

  describe("getOwner", function () {
    it("returns the zero address before the sale", async function () {
      expect(await mock.getOwner(ID)).to.equal(ethers.ZeroAddress);
    });

    it("rejects an unknown product", async function () {
      await expect(mock.getOwner("NOPE")).to.be.revertedWith("Product not found");
    });
  });
});

// The real combined contract: every module together, from the factory to a second owner.
describe("Ownership in the deployed DeviceTrail contract", function () {
  let trail, manufacturer, distributor, refurbisher, inspector, retailer, buyer, secondBuyer;

  beforeEach(async function () {
    [, manufacturer, distributor, refurbisher, inspector, retailer, buyer, secondBuyer] = await ethers.getSigners();
    trail = await (await ethers.getContractFactory("DeviceTrail")).deploy();
    const roles = [
      [manufacturer, Role.Manufacturer],
      [distributor, Role.Distributor],
      [refurbisher, Role.Refurbisher],
      [inspector, Role.Inspector],
      [retailer, Role.Retailer],
    ];
    for (const [s, r] of roles) await trail.assignRole(s.address, r);

    const as = (s) => trail.connect(s);
    await as(manufacturer).registerProduct(ID, "ThinkPad X1");
    await as(manufacturer).updateStatus(ID, Status.InTransit);
    await as(manufacturer).transferCustody(ID, refurbisher.address);
    await as(refurbisher).updateStatus(ID, Status.Refurbishing);
    await as(refurbisher).addRepairRecord(ID, "Replaced battery");
    await as(inspector).certifyInspection(ID, ethers.sha256(ethers.toUtf8Bytes("report")));
    await as(refurbisher).updateStatus(ID, Status.Inspected);
    await as(refurbisher).transferCustody(ID, retailer.address);
    await as(retailer).updateStatus(ID, Status.AvailableForSale);
  });

  it("sells the device and lets the buyer resell it", async function () {
    await trail.connect(retailer).sellDevice(ID, buyer.address);
    await trail.connect(buyer).transferOwnership(ID, secondBuyer.address);

    const p = await trail.getProduct(ID);
    expect(p.status).to.equal(Status.Sold);
    expect(p.currentCustodian).to.equal(secondBuyer.address);
    expect(await trail.getOwner(ID)).to.equal(secondBuyer.address);
    // Earlier history is untouched.
    expect((await trail.getRepairHistory(ID)).length).to.equal(1);
    expect(await trail.isInspected(ID)).to.equal(true);
  });

  it("blocks transferCustody once the device is sold, even for a buyer who holds a role", async function () {
    // A Distributor buys a laptop for its own office; it still cannot move it with transferCustody.
    await trail.connect(retailer).sellDevice(ID, distributor.address);
    await expect(trail.connect(distributor).transferCustody(ID, retailer.address)).to.be.revertedWith("Device is sold");
  });

  it("blocks transferCustody after a sale recorded only with updateStatus", async function () {
    await trail.connect(retailer).updateStatus(ID, Status.Sold);
    await expect(trail.connect(retailer).transferCustody(ID, distributor.address)).to.be.revertedWith("Device is sold");
    // The retailer can still record who bought it.
    await trail.connect(retailer).sellDevice(ID, buyer.address);
    expect(await trail.getOwner(ID)).to.equal(buyer.address);
  });

  it("keeps the lifecycle closed after the sale", async function () {
    await trail.connect(retailer).sellDevice(ID, buyer.address);
    await expect(trail.connect(retailer).updateStatus(ID, Status.Sold)).to.be.reverted;
    await expect(trail.connect(buyer).updateStatus(ID, Status.Sold)).to.be.revertedWith("Caller has no role");
  });
});
