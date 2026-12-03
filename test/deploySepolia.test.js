// Checks scripts/deploy-sepolia.js and scripts/verify-sepolia.js on Hardhat's in-memory network.
// Every file is a temporary one, so the real sepolia-roles.json and deployments/ are never touched.

const { expect } = require("chai");
const fs = require("fs");
const os = require("os");
const path = require("path");
const hre = require("hardhat");
const { deploySepolia, readRoles, verify } = require("../scripts/deploy-sepolia.js");
const { verifyFromFile } = require("../scripts/verify-sepolia.js");

const Role = { None: 0, Manufacturer: 1, Distributor: 2, Refurbisher: 3, Inspector: 4, Retailer: 5 };
const A1 = "0x00000000000000000000000000000000000000a1";
const A2 = "0x00000000000000000000000000000000000000a2";

describe("Sepolia deploy script", function () {
  let dir, logs, realLog, realRun, runCalls;

  // Writes a roles file into the temporary folder and returns its path.
  const rolesFile = (entries) => {
    const file = path.join(dir, "roles.json");
    fs.writeFileSync(file, typeof entries === "string" ? entries : JSON.stringify(entries));
    return file;
  };
  const blockNumber = () => hre.ethers.provider.getBlockNumber();

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "devicetrail-"));
    // Keep test output quiet, and record what the script prints.
    logs = [];
    realLog = console.log;
    console.log = (...args) => logs.push(args.join(" "));
    // Never call the real Etherscan: record verify:verify calls instead.
    runCalls = [];
    realRun = hre.run;
    hre.run = async (task, args) => {
      runCalls.push({ task, args });
    };
  });

  afterEach(() => {
    console.log = realLog;
    hre.run = realRun;
    fs.rmSync(dir, { recursive: true, force: true });
  });

  describe("checking the roles file before deploying", function () {
    const rejects = async (entries, message) => {
      const before = await blockNumber();
      let error;
      try {
        await deploySepolia({ rolesFile: rolesFile(entries), outDir: dir });
      } catch (e) {
        error = e;
      }
      expect(error, "deploy should have failed").to.be.an("error");
      expect(error.message).to.include(message);
      // Nothing was deployed, so no gas was spent and no deployment file was written.
      expect(await blockNumber()).to.equal(before);
      expect(fs.existsSync(path.join(dir, "hardhat.json"))).to.equal(false);
    };

    it("rejects a value that is not an address", async () => {
      await rejects({ "0xnotanaddress": "Manufacturer" }, '"0xnotanaddress" is not an address');
    });

    it("rejects an unknown role name", async () => {
      await rejects({ [A1]: "Admin" }, 'unknown role "Admin"');
    });

    it("rejects built-in JavaScript names such as toString as a role", async () => {
      await rejects({ [A1]: "toString" }, 'unknown role "toString"');
      await rejects({ [A1]: "constructor" }, 'unknown role "constructor"');
    });

    it("rejects the zero address", async () => {
      await rejects({ [hre.ethers.ZeroAddress]: "Retailer" }, "the zero address cannot hold a role");
    });

    it("rejects the same address listed twice in different letter case", async () => {
      await rejects({ [A1]: "Retailer", [A1.toUpperCase().replace("0X", "0x")]: "Inspector" }, "is listed twice");
    });

    it("rejects a file that is not valid JSON", async () => {
      await rejects("{ not json", "JSON");
    });
  });

  describe("readRoles", function () {
    it("returns checksummed addresses with their role names", () => {
      expect(readRoles(rolesFile({ [A1]: "Inspector" }))).to.deep.equal([
        { address: hre.ethers.getAddress(A1), role: "Inspector" },
      ]);
    });

    it("returns no roles when the file does not exist", () => {
      expect(readRoles(path.join(dir, "missing.json"))).to.deep.equal([]);
      expect(logs.join("\n")).to.include("deploying with no roles");
    });
  });

  describe("a successful deploy", function () {
    it("deploys, assigns every role in the file and records them", async () => {
      const out = await deploySepolia({ rolesFile: rolesFile({ [A1]: "Manufacturer", [A2]: "Retailer" }), outDir: dir });
      const trail = await hre.ethers.getContractAt("DeviceTrail", out.contract);

      expect(await trail.getRole(A1)).to.equal(Role.Manufacturer);
      expect(await trail.getRole(A2)).to.equal(Role.Retailer);

      const [deployer] = await hre.ethers.getSigners();
      expect(await trail.admin()).to.equal(deployer.address);
      expect(out.admin).to.equal(deployer.address);
      expect(out.roles).to.deep.equal({
        [hre.ethers.getAddress(A1)]: "Manufacturer",
        [hre.ethers.getAddress(A2)]: "Retailer",
      });
    });

    it("writes the deployment file with the address, transaction and assigned roles", async () => {
      const out = await deploySepolia({ rolesFile: rolesFile({ [A1]: "Inspector" }), outDir: dir });
      const saved = JSON.parse(fs.readFileSync(path.join(dir, "hardhat.json"), "utf8"));

      expect(saved).to.deep.equal(out);
      expect(saved.contract).to.match(/^0x[0-9a-fA-F]{40}$/);
      expect(saved.deployTx).to.match(/^0x[0-9a-f]{64}$/);
      expect(saved.chainId).to.equal(31337);
      expect(saved.roles).to.deep.equal({ [hre.ethers.getAddress(A1)]: "Inspector" });
    });

    it("deploys with no roles when there is no roles file", async () => {
      const out = await deploySepolia({ rolesFile: path.join(dir, "missing.json"), outDir: dir });
      const trail = await hre.ethers.getContractAt("DeviceTrail", out.contract);

      expect(out.roles).to.deep.equal({});
      expect(await trail.getRole(A1)).to.equal(Role.None);
    });

    it("writes no deployment file on a local chain unless asked to", async () => {
      await deploySepolia({ rolesFile: path.join(dir, "missing.json") });
      expect(fs.existsSync(path.join(__dirname, "..", "deployments", "hardhat.json"))).to.equal(false);
    });

    it("skips Etherscan verification on a local chain", async () => {
      await deploySepolia({ rolesFile: path.join(dir, "missing.json"), outDir: dir });
      expect(runCalls).to.deep.equal([]);
      expect(logs.join("\n")).to.include("skipping Etherscan verification");
    });
  });

  describe("verification", function () {
    it("verify asks Etherscan to verify the address with no constructor arguments", async () => {
      await verify(A1);
      expect(runCalls).to.deep.equal([{ task: "verify:verify", args: { address: A1, constructorArguments: [] } }]);
    });

    it("verify treats an already verified contract as success", async () => {
      hre.run = async () => {
        throw new Error("Contract source code already verified");
      };
      await verify(A1);
      expect(logs.join("\n")).to.include("Already verified");
    });

    it("verify:sepolia stops with a clear message when the deployment file is missing", async () => {
      let error;
      try {
        await verifyFromFile(path.join(dir, "sepolia.json"));
      } catch (e) {
        error = e;
      }
      expect(error.message).to.include("Run `npm run deploy:sepolia` first");
      expect(runCalls).to.deep.equal([]);
    });

    it("verify:sepolia verifies the contract named in the deployment file", async () => {
      const file = path.join(dir, "sepolia.json");
      fs.writeFileSync(file, JSON.stringify({ contract: A2 }));
      await verifyFromFile(file);
      expect(runCalls).to.have.length(1);
      expect(runCalls[0].args.address).to.equal(A2);
    });

    it("verify:sepolia rejects a deployment file with no contract address", async () => {
      const file = path.join(dir, "sepolia.json");
      fs.writeFileSync(file, JSON.stringify({}));
      let error;
      try {
        await verifyFromFile(file);
      } catch (e) {
        error = e;
      }
      expect(error.message).to.include("has no contract address");
    });
  });
});
