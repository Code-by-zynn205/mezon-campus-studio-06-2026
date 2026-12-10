import prisma from "../../lib/prisma.js";

async function upsertLotBlockchainRecord({
  lotId,
  network = "sepolia",
  contractAddress = "0x0000000000000000000000000000000000000000",
  txHash = null,
  blockNumber = 0n,
  metadataHash = "",
  status = "CONFIRMED",
}) {
  const lotBigInt = Number(lotId);
  const blockBigInt = Number(blockNumber || 0);

  return await prisma.blockchain_records.upsert({
    where: { lot_id: lotBigInt },
    update: {
      network,
      smart_contract: contractAddress,
      ...(txHash ? { tx_hash: txHash } : {}),
      block_number: blockBigInt,
      ...(metadataHash ? { metadate_hash: metadataHash } : {}),
      status,
    },
    create: {
      lot_id: lotBigInt,
      network,
      smart_contract: contractAddress,
      tx_hash: txHash,
      block_number: blockBigInt,
      metadate_hash: metadataHash || txHash || "",
      status,
    },
  });
}

async function findByLotId(lotId) {
  return await prisma.blockchain_records.findUnique({
    where: { lot_id: Number(lotId) },
  });
}

async function upsertEscrowLock({
  orderId,
  contractAddress = "0x0000000000000000000000000000000000000000",
  txLock = "",
  escrowAmount = 0,
  network = "sepolia",
  lockedAt = new Date(),
}) {
  const orderBigInt = Number(orderId);
  return await prisma.escrow_transactions.upsert({
    where: { order_id: orderBigInt },
    update: {
      contract_address: contractAddress,
      ...(txLock ? { tx_lock: txLock } : {}),
      escrow_amount: escrowAmount,
      network,
      status: "LOCKED",
      locked_at: lockedAt,
    },
    create: {
      order_id: orderBigInt,
      contract_address: contractAddress,
      tx_lock: txLock || `offchain-lock-${orderId}-${Date.now()}`,
      escrow_amount: escrowAmount,
      network,
      status: "LOCKED",
      locked_at: lockedAt,
      released_at: null,
    },
  });
}

async function upsertEscrowRelease({
  orderId,
  txRelease = null,
  contractAddress = "0x0000000000000000000000000000000000000000",
  escrowAmount = 0,
  network = "sepolia",
}) {
  const orderBigInt = Number(orderId);
  const now = new Date();
  return await prisma.escrow_transactions.upsert({
    where: { order_id: orderBigInt },
    update: {
      status: "RELEASED",
      ...(txRelease ? { tx_release: txRelease } : {}),
      released_at: now,
    },
    create: {
      order_id: orderBigInt,
      contract_address: contractAddress,
      tx_lock: txRelease || `offchain-lock-${orderId}`,
      tx_release: txRelease,
      escrow_amount: escrowAmount,
      network,
      status: "RELEASED",
      locked_at: now,
      released_at: now,
    },
  });
}

async function upsertEscrowRefund({
  orderId,
  txRefund = null,
  contractAddress = "0x0000000000000000000000000000000000000000",
  escrowAmount = 0,
  network = "sepolia",
}) {
  const orderBigInt = Number(orderId);
  const now = new Date();
  return await prisma.escrow_transactions.upsert({
    where: { order_id: orderBigInt },
    update: {
      status: "REFUNDED",
      ...(txRefund ? { tx_refund: txRefund } : {}),
      released_at: now,
    },
    create: {
      order_id: orderBigInt,
      contract_address: contractAddress,
      tx_lock: txRefund || `offchain-lock-${orderId}`,
      tx_refund: txRefund,
      escrow_amount: escrowAmount,
      network,
      status: "REFUNDED",
      locked_at: now,
      released_at: now,
    },
  });
}

export default {
  upsertLotBlockchainRecord,
  findByLotId,
  upsertEscrowLock,
  upsertEscrowRelease,
  upsertEscrowRefund,
};
