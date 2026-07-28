import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { ethers } from "ethers";
import dotenv from "dotenv";

dotenv.config({ override: true });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const FALLBACK_SHRIMP_MARKETPLACE_ABI = [
  "function admin() external view returns (address)",
  "function TIMELOCK_DURATION() external view returns (uint256)",
  "function setTimelockDuration(uint256 _duration) external",
  "function transferAdmin(address _newAdmin) external",
  "function lotExists(uint256 _lotId) external view returns (bool)",
  "function getOrderInfo(uint256 _orderId) external view returns (uint256 lotId, address buyer, bool canClaimTimelock)",
  "function createLot(uint256 _lotId, string calldata _metadataCid) external",
  "function getLot(uint256 _lotId) external view returns (uint256 lotId, address farmer, string memory metadataCid, uint256 createdAt)",
  "function registerOrder(uint256 _orderId, uint256 _lotId, address _buyer) external",
  "function lockPayment(uint256 _orderId) external payable",
  "function releasePayment(uint256 _orderId) external",
  "function refundPayment(uint256 _orderId) external",
  "function claimAfterTimelock(uint256 _orderId) external",
  "function getEscrow(uint256 _orderId) external view returns (uint256 orderId, address buyer, address farmer, uint256 amount, uint8 status, uint256 lockedAt)",
  "event AdminTransferred(address indexed previousAdmin, address indexed newAdmin)",
  "event TimelockDurationUpdated(uint256 previousDuration, uint256 newDuration)",
  "event LotCreated(uint256 indexed lotId, string metadataCid, address indexed farmer, uint256 createdAt)",
  "event OrderRegistered(uint256 indexed orderId, uint256 indexed lotId)",
  "event PaymentLocked(uint256 indexed orderId, address indexed buyer, address indexed farmer, uint256 amount)",
  "event PaymentReleased(uint256 indexed orderId, address indexed buyer, address indexed farmer, uint256 amount)",
  "event PaymentRefunded(uint256 indexed orderId, address indexed buyer, uint256 amount)",
];

function loadCanonicalAbi() {
  try {
    const canonicalPath = path.resolve(
      __dirname,
      "../../../../blockchain/abi/ShrimpMarketplace.json",
    );
    if (fs.existsSync(canonicalPath)) {
      const parsed = JSON.parse(fs.readFileSync(canonicalPath, "utf8"));
      if (Array.isArray(parsed?.abi) && parsed.abi.length > 0) {
        return parsed.abi;
      }
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn("[Blockchain] Failed to read canonical ABI JSON, using built-in ABI:", err.message);
  }
  return FALLBACK_SHRIMP_MARKETPLACE_ABI;
}

export const SHRIMP_MARKETPLACE_ABI = loadCanonicalAbi();

let cachedProvider = null;
let cachedContract = null;

export function getBlockchainConfig() {
  const rpcUrl = (
    process.env.BLOCKCHAIN_RPC_URL ||
    process.env.SEPOLIA_RPC_URL ||
    ""
  ).trim();
  const contractAddress = (
    process.env.CONTRACT_ADDRESS ||
    process.env.SMART_CONTRACT_ADDRESS ||
    "0x0000000000000000000000000000000000000000"
  ).trim();
  const network = (process.env.BLOCKCHAIN_NETWORK || "sepolia").trim();

  const isConfigured =
    Boolean(rpcUrl) &&
    ethers.isAddress(contractAddress) &&
    contractAddress !== ethers.ZeroAddress;

  return {
    rpcUrl,
    contractAddress,
    network,
    isConfigured,
  };
}

export function getProvider() {
  const { rpcUrl, isConfigured } = getBlockchainConfig();
  if (!isConfigured) {
    return null;
  }
  if (!cachedProvider) {
    cachedProvider = new ethers.JsonRpcProvider(rpcUrl);
  }
  return cachedProvider;
}

export function getContract() {
  const { contractAddress, isConfigured } = getBlockchainConfig();
  if (!isConfigured) {
    return null;
  }
  if (!cachedContract) {
    const provider = getProvider();
    if (!provider) return null;
    cachedContract = new ethers.Contract(
      contractAddress,
      loadCanonicalAbi(),
      provider,
    );
  }
  return cachedContract;
}

export async function verifyTransactionHash(txHash, overrideBlockNumber) {
  const { contractAddress, network, isConfigured } = getBlockchainConfig();

  if (!txHash) {
    return {
      verified: false,
      txHash: null,
      blockNumber: Number(overrideBlockNumber || 0),
      status: "PENDING",
      network,
      contractAddress,
    };
  }

  if (!isConfigured) {
    return {
      verified: false,
      txHash,
      blockNumber: Number(overrideBlockNumber || 0),
      status: "CONFIRMED",
      network,
      contractAddress,
    };
  }

  try {
    const provider = getProvider();
    const receipt = await provider.getTransactionReceipt(txHash);
    if (!receipt) {
      return {
        verified: false,
        txHash,
        blockNumber: Number(overrideBlockNumber || 0),
        status: "CONFIRMED",
        network,
        contractAddress,
      };
    }

    return {
      verified: receipt.status === 1,
      txHash,
      blockNumber: Number(receipt.blockNumber || overrideBlockNumber || 0),
      status: receipt.status === 1 ? "CONFIRMED" : "FAILED",
      network,
      contractAddress: receipt.to || contractAddress,
    };
  } catch (err) {
    console.warn(`[Blockchain] Failed to verify txHash ${txHash}: ${err.message}`);
    return {
      verified: false,
      txHash,
      blockNumber: Number(overrideBlockNumber || 0),
      status: "CONFIRMED",
      network,
      contractAddress,
    };
  }
}

export default {
  SHRIMP_MARKETPLACE_ABI,
  getBlockchainConfig,
  getProvider,
  getContract,
  verifyTransactionHash,
};
