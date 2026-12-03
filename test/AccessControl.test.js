const { expect } = require("chai");
const { ethers } = require("hardhat");

const Role = { None: 0, Manufacturer: 1, Distributor: 2, Refurbisher: 3, Inspector: 4, Retailer: 5 };

describe("AccessControl", function () {
  let mock, admin, alice, bob;

  beforeEach(async function () {
    [admin, alice, bob] = await ethers.getSigners();
    mock = await (await ethers.getContractFactory("AccessControlMock")).deploy();
  });

  it("makes the deployer the admin", async function () {
    expect(await mock.admin()).to.equal(admin.address);
  });

  it("returns Role.None for an address with no role", async function () {
    expect(await mock.getRole(alice.address)).to.equal(Role.None);
  });

  it("lets the admin assign a role and emits RoleAssigned", async function () {
    await expect(mock.assignRole(alice.address, Role.Manufacturer))
      .to.emit(mock, "RoleAssigned")
      .withArgs(alice.address, Role.Manufacturer);
    expect(await mock.getRole(alice.address)).to.equal(Role.Manufacturer);
  });

  it("lets the admin change or remove a role", async function () {
    await mock.assignRole(alice.address, Role.Inspector);
    await mock.assignRole(alice.address, Role.None);
    expect(await mock.getRole(alice.address)).to.equal(Role.None);
  });

  it("rejects role assignment from a non-admin", async function () {
    await expect(mock.connect(alice).assignRole(bob.address, Role.Retailer)).to.be.revertedWith("Only admin");
  });

  it("rejects the zero address", async function () {
    await expect(mock.assignRole(ethers.ZeroAddress, Role.Retailer)).to.be.revertedWith("Zero address");
  });

  it("onlyRole accepts the right role and rejects every other one", async function () {
    await mock.assignRole(alice.address, Role.Manufacturer);
    expect(await mock.connect(alice).manufacturerOnly()).to.equal(true);
    await expect(mock.connect(bob).manufacturerOnly()).to.be.revertedWith("Caller has the wrong role");
  });

  describe("revokeRole", function () {
    it("removes the role and emits RoleRevoked with the old role", async function () {
      await mock.assignRole(alice.address, Role.Refurbisher);
      await expect(mock.revokeRole(alice.address))
        .to.emit(mock, "RoleRevoked")
        .withArgs(alice.address, Role.Refurbisher);
      expect(await mock.getRole(alice.address)).to.equal(Role.None);
    });

    it("stops the revoked account from using its old role", async function () {
      await mock.assignRole(alice.address, Role.Manufacturer);
      await mock.revokeRole(alice.address);
      await expect(mock.connect(alice).manufacturerOnly()).to.be.revertedWith("Caller has the wrong role");
    });

    it("rejects revoking an address that has no role", async function () {
      await expect(mock.revokeRole(alice.address)).to.be.revertedWith("No role to revoke");
    });

    it("rejects revokeRole from a non-admin", async function () {
      await mock.assignRole(bob.address, Role.Retailer);
      await expect(mock.connect(alice).revokeRole(bob.address)).to.be.revertedWith("Only admin");
    });
  });

  describe("pause switch", function () {
    it("starts unpaused", async function () {
      expect(await mock.paused()).to.equal(false);
    });

    it("lets the admin pause and unpause, with events", async function () {
      await expect(mock.pause()).to.emit(mock, "Paused").withArgs(admin.address);
      expect(await mock.paused()).to.equal(true);
      await expect(mock.unpause()).to.emit(mock, "Unpaused").withArgs(admin.address);
      expect(await mock.paused()).to.equal(false);
    });

    it("rejects pause and unpause from a non-admin", async function () {
      await expect(mock.connect(alice).pause()).to.be.revertedWith("Only admin");
      await mock.pause();
      await expect(mock.connect(alice).unpause()).to.be.revertedWith("Only admin");
    });

    it("rejects pausing twice or unpausing when not paused", async function () {
      await expect(mock.unpause()).to.be.revertedWith("Not paused");
      await mock.pause();
      await expect(mock.pause()).to.be.revertedWith("Already paused");
    });

    it("still lets the admin assign and revoke roles while paused", async function () {
      await mock.pause();
      await mock.assignRole(alice.address, Role.Inspector);
      await mock.revokeRole(alice.address);
      expect(await mock.getRole(alice.address)).to.equal(Role.None);
    });
  });
});
