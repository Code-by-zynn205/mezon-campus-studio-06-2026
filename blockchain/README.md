# ShrimpChain — Blockchain & Smart Contracts (`blockchain/`)

On-chain Proof-of-Origin Registry and Non-Custodial ETH Escrow smart contract (`ShrimpMarketplace.sol`) built on **Hardhat 3**, **Solidity `0.8.28`**, **Ethers.js v6**, and **Hardhat Ignition**.

---

## 1. Smart Contract Overview (`contracts/ShrimpMarketplace.sol`)

- **Proof of Origin (`createLot`, `getLot`, `lotExists`):** Farmers anchor shrimp lot IPFS metadata CIDs (`metadataCid` containing video/certificate hashes and AI grading results) on-chain with immutable timestamps.
- **Order Linkage (`registerOrder`, `getOrderInfo`):** Buyers (or Marketplace Admin) bind off-chain order IDs to verified on-chain lot IDs.
- **Non-Custodial Escrow (`lockPayment`, `releasePayment`, `refundPayment`, `claimAfterTimelock`, `getEscrow`):**
  - Buyers lock ETH into escrow (`LOCKED`, recording `lockedAt = block.timestamp`).
  - Buyers release ETH to the farmer upon confirming delivery (`RELEASED`).
  - Only the lot's **Farmer** or **Admin** can trigger `refundPayment` back to the buyer (`REFUNDED`) — buyers cannot unilaterally self-refund locked escrow.
  - Farmers are protected against unresponsive buyers via `claimAfterTimelock` after `TIMELOCK_DURATION` (default `14 days`).
  - Protected against same-function and cross-function reentrancy via an explicit `nonReentrant` guard on all ETH-transferring functions.
- **Administration (`admin`, `transferAdmin`, `setTimelockDuration`):** Role-gated administrative management with `AdminTransferred` and `TimelockDurationUpdated` events.

### Canonical ABI Export
The canonical ABI JSON consumed by `backend/` and `frontend/` is tracked at:
- `blockchain/abi/ShrimpMarketplace.json` (contains `{ contractName, abi, humanReadableAbi, networks }`).

---

## 2. Prerequisites & Setup

```powershell
cd blockchain
npm install
Copy-Item .env.example .env
```

Edit `.env` if deploying to **Ethereum Sepolia (`chainId: 11155111`)**:
- `SEPOLIA_RPC_URL` — Sepolia JSON-RPC endpoint
- `SEPOLIA_PRIVATE_KEY` — Deployer wallet private key (becomes initial `admin`)
- `ETHERSCAN_API_KEY` — *(Optional)* Etherscan API key for contract verification

---

## 3. Compile & Unit Tests

Compile all Solidity contracts and generate TypeChain bindings:

```powershell
npx hardhat compile
```

Export/refresh `blockchain/abi/ShrimpMarketplace.json` directly from compiled artifacts:

```powershell
npm run export-abi
```

Run the full test suite (happy paths, authorization checks, 14-day timelock simulation, and malicious receiver reentrancy simulations):

```powershell
npx hardhat test
```

---

## 4. Local Deployment (`localhost`, `chainId: 31337`)

1. Start a local Hardhat JSON-RPC node in Terminal 1 (`http://127.0.0.1:8545`, `chainId: 31337`):

```powershell
npx hardhat node
```

2. Deploy `ShrimpMarketplace` in Terminal 2 using either **Hardhat Ignition** or the **Deployment Script** (which also records the deployed address in `abi/ShrimpMarketplace.json`):

```powershell
# Option A: Deploy via script & auto-update abi/ShrimpMarketplace.json
npx hardhat run scripts/deploy.ts --network localhost

# Option B: Deploy via Hardhat Ignition module
npx hardhat ignition deploy ignition/modules/ShrimpMarketplace.ts --network localhost
```

3. Copy the printed contract address into:
   - `backend/.env` → `CONTRACT_ADDRESS=<deployed_address>`, `BLOCKCHAIN_RPC_URL=http://127.0.0.1:8545`, `BLOCKCHAIN_NETWORK=hardhat`
   - `frontend/.env` → `VITE_CONTRACT_ADDRESS=<deployed_address>`, `VITE_CHAIN_ID=31337`

---

## 5. Sepolia Testnet Deployment (`sepolia`, `chainId: 11155111`)

Ensure `SEPOLIA_RPC_URL` and `SEPOLIA_PRIVATE_KEY` are set in `blockchain/.env`, then run:

```powershell
# Option A: Deploy via script & auto-update abi/ShrimpMarketplace.json
npx hardhat run scripts/deploy.ts --network sepolia

# Option B: Deploy via Hardhat Ignition module
npx hardhat ignition deploy ignition/modules/ShrimpMarketplace.ts --network sepolia
```

Optional Etherscan contract verification:

```powershell
npx hardhat verify --network sepolia <DEPLOYED_CONTRACT_ADDRESS>
```

After deployment, update `backend/.env` (`CONTRACT_ADDRESS`, `SEPOLIA_RPC_URL`, `BLOCKCHAIN_NETWORK=sepolia`) and `frontend/.env` (`VITE_CONTRACT_ADDRESS`, `VITE_CHAIN_ID=11155111`).
