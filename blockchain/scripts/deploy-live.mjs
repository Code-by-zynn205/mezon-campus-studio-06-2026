import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ethers } from "ethers";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const artifactPath = path.join(
  ROOT,
  "artifacts",
  "contracts",
  "ShrimpMarketplace.sol",
  "ShrimpMarketplace.json",
);
const abiOutPath = path.join(ROOT, "abi", "ShrimpMarketplace.json");

const rpcUrl = process.env.BLOCKCHAIN_RPC_URL || "http://127.0.0.1:8545";
const deployerKey =
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";

async function main() {
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const wallet = new ethers.Wallet(deployerKey, provider);
  const factory = new ethers.ContractFactory(
    artifact.abi,
    artifact.bytecode,
    wallet,
  );
  const contract = await factory.deploy();
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  const admin = await contract.admin();

  let existing = {};
  if (fs.existsSync(abiOutPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(abiOutPath, "utf8"));
    } catch {
      existing = {};
    }
  }
  const networks = { ...(existing.networks || {}) };
  networks["31337"] = {
    network: "hardhat",
    chainId: 31337,
    address,
    admin,
    deployedAt: new Date().toISOString(),
  };

  fs.mkdirSync(path.dirname(abiOutPath), { recursive: true });
  fs.writeFileSync(
    abiOutPath,
    JSON.stringify(
      {
        contractName: "ShrimpMarketplace",
        sourceName: "contracts/ShrimpMarketplace.sol",
        compilerVersion: "0.8.28",
        humanReadableAbi: contract.interface.format(false),
        abi: artifact.abi,
        networks,
      },
      null,
      2,
    ) + "\n",
  );

  console.log(`DEPLOYED_CONTRACT_ADDRESS=${address}`);
  console.log(`DEPLOYED_ADMIN_ADDRESS=${admin}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

