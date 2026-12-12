import { ethers } from "ethers";

const FARMER_KEYS = {
  "0x70997970c51812dc3a010c7d01b50e0d17dc79c8":
    "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc":
    "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
};

const ABI = [
  "function createLot(uint256 _lotId, string calldata _metadataCid) external",
  "function getLot(uint256 _lotId) external view returns (uint256 lotId, address farmer, string memory metadataCid, uint256 createdAt)",
];

const RPC_URL = "http://127.0.0.1:8545";
const CONTRACT_ADDR = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

async function main() {
  const provider = new ethers.JsonRpcProvider(RPC_URL, undefined, { cacheTimeout: -1 });
  const res = await fetch("http://localhost:5000/api/lots?limit=50");
  const json = await res.json();
  const lots = json.data?.result?.lots || [];
  console.log("Found lots in Neon DB:", lots.length);

  const ro = new ethers.Contract(CONTRACT_ADDR, ABI, provider);
  for (const lot of lots) {
    let exists = false;
    try {
      const onchain = await ro.getLot(lot.id);
      if (onchain && onchain.farmer && onchain.farmer !== ethers.ZeroAddress) {
        exists = true;
      }
    } catch {
      exists = false;
    }
    if (exists) {
      console.log(`Lot #${lot.id} (${lot.lote_code}) already on-chain`);
      continue;
    }
    const fAddr = (
      lot.farmer?.wallet_address ||
      "0x70997970c51812dc3a010c7d01b50e0d17dc79c8"
    ).toLowerCase();
    const pk =
      FARMER_KEYS[fAddr] ||
      FARMER_KEYS["0x70997970c51812dc3a010c7d01b50e0d17dc79c8"];
    const wallet = new ethers.Wallet(pk, provider);
    const rw = new ethers.Contract(CONTRACT_ADDR, ABI, wallet);
    const cid =
      lot.ipfs_metadata?.metadata_cid ||
      lot.ipfs_metadata?.ipfs_cid ||
      `QmShrimpChainLot${lot.id}`;
    const nonce = await provider.getTransactionCount(wallet.address, "pending");
    const tx = await rw.createLot(lot.id, cid, { nonce });
    await tx.wait();
    console.log(`Synced Lot #${lot.id} (${lot.lote_code}) -> tx ${tx.hash}`);
  }
  console.log("ALL LOTS SYNCED TO HARDHAT!");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
