import { ethers } from "ethers";
import prisma from "../../lib/prisma.js";
import ApiError from "../../utils/ApiError.js";
import websocketService from "../../websocket/websocket.service.js";
import blockchainClient from "./blockchain.client.js";
import blockchainRepository from "./blockchain.repository.js";

let listenerAttached = false;

async function recordLotOnChain({
  lotId,
  txHash,
  blockNumber,
  network,
  contractAddress,
  metadataCid,
}) {
  const lot = await prisma.shrimpLot.findUnique({
    where: { id: Number(lotId) },
    include: { ipfs_metadata: true },
  });

  if (!lot) {
    throw new ApiError(404, "Lot not found");
  }

  websocketService.emitLotProgress({
    lotId: lot.id,
    stage: "BLOCKCHAIN",
    progress: 85,
    status: "IN_PROGRESS",
    message: "Đang xác thực giao dịch Blockchain...",
    data: { txHash },
  });

  const verification = await blockchainClient.verifyTransactionHash(
    txHash,
    blockNumber,
  );

  const resolvedNetwork = network || verification.network || "sepolia";
  const resolvedContract =
    contractAddress ||
    verification.contractAddress ||
    "0x0000000000000000000000000000000000000000";
  const resolvedMetadataHash =
    metadataCid || lot.ipfs_metadata?.cid || txHash || "";

  const record = await blockchainRepository.upsertLotBlockchainRecord({
    lotId: lot.id,
    network: resolvedNetwork,
    contractAddress: resolvedContract,
    txHash: txHash || null,
    blockNumber: verification.blockNumber,
    metadataHash: resolvedMetadataHash,
    status: verification.status,
  });

  let updatedLot = lot;
  if (
    verification.status === "CONFIRMED" &&
    (lot.status === "DRAFT" || lot.status === "AI_ANALYZED")
  ) {
    updatedLot = await prisma.shrimpLot.update({
      where: { id: lot.id },
      data: { status: "LISTED" },
    });
  }

  websocketService.emitLotProgress({
    lotId: lot.id,
    stage: "DONE",
    progress: 100,
    status: "COMPLETED",
    message: "Lô tôm đã được chứng thực nguồn gốc và niêm yết thành công!",
    data: {
      txHash: record.tx_hash,
      blockNumber: record.block_number?.toString(),
      status: updatedLot.status,
    },
  });

  return {
    blockchainRecord: record,
    lot: updatedLot,
    verifiedOnChain: verification.verified,
  };
}

async function recordEscrowLock({ orderId, txHash, escrowAmount, network, contractAddress }) {
  const verification = await blockchainClient.verifyTransactionHash(txHash);
  return await blockchainRepository.upsertEscrowLock({
    orderId,
    contractAddress: contractAddress || verification.contractAddress,
    txLock: txHash || "",
    escrowAmount: escrowAmount ?? 0,
    network: network || verification.network,
    lockedAt: new Date(),
  });
}

async function recordEscrowRelease({ orderId, txHash, escrowAmount, network, contractAddress }) {
  const verification = await blockchainClient.verifyTransactionHash(txHash);
  return await blockchainRepository.upsertEscrowRelease({
    orderId,
    txRelease: txHash || null,
    contractAddress: contractAddress || verification.contractAddress,
    escrowAmount: escrowAmount ?? 0,
    network: network || verification.network,
  });
}

async function recordEscrowRefund({ orderId, txHash, escrowAmount, network, contractAddress }) {
  const verification = await blockchainClient.verifyTransactionHash(txHash);
  return await blockchainRepository.upsertEscrowRefund({
    orderId,
    txRefund: txHash || null,
    contractAddress: contractAddress || verification.contractAddress,
    escrowAmount: escrowAmount ?? 0,
    network: network || verification.network,
  });
}

function startBlockchainEventListener() {
  if (listenerAttached) {
    return;
  }

  const config = blockchainClient.getBlockchainConfig();
  if (!config.isConfigured) {
    console.log(
      "[Blockchain] BLOCKCHAIN_RPC_URL / CONTRACT_ADDRESS not configured — event listener inactive (safe fallback).",
    );
    return;
  }

  try {
    const provider = blockchainClient.getProvider();
    const contract = blockchainClient.getContract();
    if (!provider || !contract) {
      return;
    }

    provider.on("error", (err) => {
      console.warn("[Blockchain] Provider warning:", err.message);
    });

    contract.on(
      "LotCreated",
      async (lotId, metadataCid, farmer, createdAt, event) => {
        try {
          const txHash = event?.log?.transactionHash || null;
          const blockNumber = event?.log?.blockNumber || 0;
          await blockchainRepository.upsertLotBlockchainRecord({
            lotId: lotId.toString(),
            network: config.network,
            contractAddress: config.contractAddress,
            txHash,
            blockNumber: Number(blockNumber),
            metadataHash: metadataCid,
            status: "CONFIRMED",
          });
        } catch (err) {
          console.warn("[Blockchain] LotCreated sync error:", err.message);
        }
      },
    );

    contract.on(
      "PaymentLocked",
      async (orderId, buyer, farmer, amount, event) => {
        try {
          const txHash = event?.log?.transactionHash || "";
          const ethAmount = Number(ethers.formatEther(amount));
          await blockchainRepository.upsertEscrowLock({
            orderId: orderId.toString(),
            contractAddress: config.contractAddress,
            txLock: txHash,
            escrowAmount: ethAmount,
            network: config.network,
            lockedAt: new Date(),
          });
        } catch (err) {
          console.warn("[Blockchain] PaymentLocked sync error:", err.message);
        }
      },
    );

    contract.on(
      "PaymentReleased",
      async (orderId, buyer, farmer, amount, event) => {
        try {
          const txHash = event?.log?.transactionHash || null;
          const ethAmount = Number(ethers.formatEther(amount));
          await blockchainRepository.upsertEscrowRelease({
            orderId: orderId.toString(),
            txRelease: txHash,
            contractAddress: config.contractAddress,
            escrowAmount: ethAmount,
            network: config.network,
          });
        } catch (err) {
          console.warn("[Blockchain] PaymentReleased sync error:", err.message);
        }
      },
    );

    contract.on("PaymentRefunded", async (orderId, buyer, amount, event) => {
      try {
        const txHash = event?.log?.transactionHash || null;
        const ethAmount = Number(ethers.formatEther(amount));
        await blockchainRepository.upsertEscrowRefund({
          orderId: orderId.toString(),
          txRefund: txHash,
          contractAddress: config.contractAddress,
          escrowAmount: ethAmount,
          network: config.network,
        });
      } catch (err) {
        console.warn("[Blockchain] PaymentRefunded sync error:", err.message);
      }
    });

    listenerAttached = true;
    console.log(
      `[Blockchain] Listening to ShrimpMarketplace events on ${config.network} (${config.contractAddress})`,
    );
  } catch (err) {
    console.warn(
      "[Blockchain] Could not attach live event listener:",
      err.message,
    );
  }
}

export default {
  recordLotOnChain,
  recordEscrowLock,
  recordEscrowRelease,
  recordEscrowRefund,
  startBlockchainEventListener,
};
