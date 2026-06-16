import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Interface } from "ethers";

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

export function exportCanonicalAbi(deploymentEntry = null) {
  if (!fs.existsSync(ARTIFACT_PATH)) {
    throw new Error(
      `Compiled artifact not found at ${ARTIFACT_PATH}. Run "npx hardhat compile" first.`
    );
  }

  const artifact = JSON.parse(fs.readFileSync(ARTIFACT_PATH, "utf8"));
  const iface = new Interface(artifact.abi);
  const humanReadableAbi = iface.format(false);

  let existingNetworks = {};
  if (fs.existsSync(ABI_OUTPUT_PATH)) {
    try {
      const existing = JSON.parse(fs.readFileSync(ABI_OUTPUT_PATH, "utf8"));
      if (existing && typeof existing.networks === "object" && existing.networks !== null) {
        existingNetworks = { ...existing.networks };
      }
    } catch {
      existingNetworks = {};
    }
  }

  if (deploymentEntry && deploymentEntry.chainId) {
    existingNetworks[String(deploymentEntry.chainId)] = {
      network: deploymentEntry.network,
      chainId: Number(deploymentEntry.chainId),
      address: deploymentEntry.address,
      admin: deploymentEntry.admin,
      deployedAt: deploymentEntry.deployedAt || new Date().toISOString(),
    };
  }

  const payload = {
    contractName: artifact.contractName || "ShrimpMarketplace",
    sourceName: artifact.sourceName || "contracts/ShrimpMarketplace.sol",
    compilerVersion: "0.8.28",
    humanReadableAbi,
    abi: artifact.abi,
    networks: existingNetworks,
  };

  fs.mkdirSync(ABI_OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(ABI_OUTPUT_PATH, JSON.stringify(payload, null, 2) + "\n", "utf8");

  return { outputPath: ABI_OUTPUT_PATH, payload };
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  const { outputPath, payload } = exportCanonicalAbi();
  console.log(
    `Exported canonical ABI (${payload.abi.length} entries) to ${outputPath}`
  );
}
