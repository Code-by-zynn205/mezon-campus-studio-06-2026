import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { network } from "hardhat";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BLOCKCHAIN_ROOT = path.resolve(__dirname, "..");

const ARTIFACT_PATH = path.join(
  BLOCKCHAIN_ROOT,
  "artifacts",
  "contracts",
  "ShrimpMarketplace.sol",
  "ShrimpMarketplace.json"
);

const ABI_OUTPUT_DIR = path.join(BLOCKCHAIN_ROOT, "abi");
const ABI_OUTPUT_PATH = path.join(ABI_OUTPUT_DIR, "ShrimpMarketplace.json");

function writeCanonicalAbiWithDeployment(params: {
  networkName: string;
  chainId: bigint;
  contractAddress: string;
  adminAddress: string;
  humanReadableAbi: string[];
}) {
  if (!fs.existsSync(ARTIFACT_PATH)) {
    throw new Error(
      `Compiled artifact not found at ${ARTIFACT_PATH}. Run "npx hardhat compile" first.`
    );
  }

  const artifact = JSON.parse(fs.readFileSync(ARTIFACT_PATH, "utf8"));
  let networks: Record<string, unknown> = {};

  if (fs.existsSync(ABI_OUTPUT_PATH)) {
    try {
      const existing = JSON.parse(fs.readFileSync(ABI_OUTPUT_PATH, "utf8"));
      if (existing && typeof existing.networks === "object" && existing.networks !== null) {
        networks = { ...existing.networks };
      }
    } catch {
      networks = {};
    }
  }

  const chainKey = params.chainId.toString();
  networks[chainKey] = {
    network: params.networkName,
    chainId: Number(params.chainId),
    address: params.contractAddress,
    admin: params.adminAddress,
    deployedAt: new Date().toISOString(),
  };

  const output = {
    contractName: artifact.contractName || "ShrimpMarketplace",
    sourceName: artifact.sourceName || "contracts/ShrimpMarketplace.sol",
    compilerVersion: "0.8.28",
    humanReadableAbi: params.humanReadableAbi,
    abi: artifact.abi,
    networks,
  };

  fs.mkdirSync(ABI_OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(ABI_OUTPUT_PATH, JSON.stringify(output, null, 2) + "\n", "utf8");
  return ABI_OUTPUT_PATH;
}

async function main() {
  const { ethers, networkName } = await network.create();
  const [deployer] = await ethers.getSigners();
  const netInfo = await ethers.provider.getNetwork();
  const chainId = netInfo.chainId;

  console.log("==================================================");
  console.log(`Deploying ShrimpMarketplace to network: ${networkName} (chainId: ${chainId})`);
  console.log(`Deployer wallet: ${deployer.address}`);
  console.log("==================================================");

  const marketplace = await ethers.deployContract("ShrimpMarketplace");
  await marketplace.waitForDeployment();

  const contractAddress = await marketplace.getAddress();
  const adminAddress = await marketplace.admin();
  const humanReadableAbi = marketplace.interface.format(false);

  const savedAbiPath = writeCanonicalAbiWithDeployment({
    networkName,
    chainId,
    contractAddress,
    adminAddress,
    humanReadableAbi,
  });

  console.log("==================================================");
  console.log("ShrimpMarketplace deployed successfully!");
  console.log(`Network       : ${networkName} (chainId: ${chainId})`);
  console.log(`Address       : ${contractAddress}`);
  console.log(`Admin         : ${adminAddress}`);
  console.log(`ABI Synced To : ${savedAbiPath}`);
  console.log("==================================================");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Deployment failed:", error);
    process.exit(1);
  });
