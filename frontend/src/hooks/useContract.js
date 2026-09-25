// src/hooks/useContract.js
import { useState, useCallback, useEffect } from "react";
import {
  BrowserProvider,
  Contract,
  JsonRpcProvider,
  Wallet,
  parseEther,
  formatEther,
} from "ethers";
import {
  LOCAL_HARDHAT_RPC_URL,
  getActiveBuiltinRoleWallet,
} from "../constants/hardhatRoleWallets";

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

export const CONTRACT_ADDRESS =
  (import.meta.env.VITE_CONTRACT_ADDRESS || ZERO_ADDRESS).trim() || ZERO_ADDRESS;

export const TARGET_CHAIN_ID = Number(
  import.meta.env.VITE_CHAIN_ID || 11155111,
);

export const IS_MOCK_CONTRACT =
  CONTRACT_ADDRESS.toLowerCase() === ZERO_ADDRESS.toLowerCase();

export const SHRIMP_MARKETPLACE_ABI = [
  "function admin() external view returns (address)",
  "function TIMELOCK_DURATION() external view returns (uint256)",
  "function transferAdmin(address _newAdmin) external",
  "function setTimelockDuration(uint256 _duration) external",
  "function createLot(uint256 _lotId, string calldata _metadataCid) external",
  "function getLot(uint256 _lotId) external view returns (uint256 lotId, address farmer, string memory metadataCid, uint256 createdAt)",
  "function lotExists(uint256 _lotId) external view returns (bool exists)",
  "function registerOrder(uint256 _orderId, uint256 _lotId, address _buyer) external",
  "function getOrderInfo(uint256 _orderId) external view returns (uint256 lotId, address buyer, bool canClaimTimelock)",
  "function lockPayment(uint256 _orderId) external payable",
  "function releasePayment(uint256 _orderId) external",
  "function refundPayment(uint256 _orderId) external",
  "function claimAfterTimelock(uint256 _orderId) external",
  "function getEscrow(uint256 _orderId) external view returns (uint256 orderId, address buyer, address farmer, uint256 amount, uint8 status, uint256 lockedAt)",
  "event LotCreated(uint256 indexed lotId, string metadataCid, address indexed farmer, uint256 createdAt)",
  "event OrderRegistered(uint256 indexed orderId, uint256 indexed lotId)",
  "event PaymentLocked(uint256 indexed orderId, address indexed buyer, address indexed farmer, uint256 amount)",
  "event PaymentReleased(uint256 indexed orderId, address indexed buyer, address indexed farmer, uint256 amount)",
  "event PaymentRefunded(uint256 indexed orderId, address indexed buyer, uint256 amount)",
  "event AdminTransferred(address indexed previousAdmin, address indexed newAdmin)",
  "event TimelockDurationUpdated(uint256 previousDuration, uint256 newDuration)",
];

const LEGACY_ESCROW_ABI = [
  "function getEscrow(uint256 _orderId) external view returns (uint256 orderId, address buyer, address farmer, uint256 amount, uint8 status)",
];

function generateMockTxHash(seed = 0) {
  const nowHex = Date.now().toString(16).padStart(12, "0");
  const seedHex = Math.abs(Number(seed) || 1).toString(16).padStart(8, "0");
  const filler = "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f6";
  return `0x${(nowHex + seedHex + filler).slice(0, 64)}`;
}

export function parseWeb3Error(err) {
  if (!err) return "Giao dịch Blockchain thất bại.";
  const code = err?.code || err?.info?.error?.code;
  const rawMsg =
    err?.reason ||
    err?.shortMessage ||
    err?.info?.error?.message ||
    err?.message ||
    String(err);

  if (
    code === 4001 ||
    code === "ACTION_REJECTED" ||
    /user rejected|user denied|rejected/i.test(rawMsg)
  ) {
    return "Bạn đã từ chối ký giao dịch trên ví MetaMask.";
  }
  if (/insufficient funds/i.test(rawMsg)) {
    return "Số dư ETH trong ví không đủ để thanh toán giá trị ký quỹ và phí gas.";
  }
  if (/Lot already exists/i.test(rawMsg)) {
    return "Lô hàng này đã được ghi nhận trên Smart Contract trước đó.";
  }
  if (/Lot does not exist|lot no exits/i.test(rawMsg)) {
    return "Lô hàng chưa được niêm yết trên Smart Contract (cần Farmer ký createLot trước).";
  }
  if (/Escrow already exists/i.test(rawMsg)) {
    return "Đơn hàng này đã được khóa cọc Escrow trên chuỗi.";
  }
  if (/Escrow is not locked/i.test(rawMsg)) {
    return "Tiền ký quỹ của đơn hàng hiện không ở trạng thái LOCKED trên Smart Contract.";
  }
  if (/Timelock|not expired|too early/i.test(rawMsg)) {
    return "Chưa hết thời gian khóa an toàn (Time-lock), chưa thể rút tiền tự động.";
  }
  if (/Not authorized|Not the buyer|Only farmer/i.test(rawMsg)) {
    return "Địa chỉ ví hiện tại không có quyền thực hiện thao tác này trên Smart Contract.";
  }
  return rawMsg;
}

/**
 * Quy đổi số tiền đơn hàng (VND / USDT / ETH) sang giá trị ETH ký quỹ trên Testnet/Local
 * để không vượt quá số dư ví thử nghiệm nhưng vẫn đảm bảo giá trị > 0 trên Smart Contract.
 */
export function computeEscrowEthAmount(totalAmount, currency = "VND") {
  const num = Number(totalAmount) || 0;
  if (num <= 0) return "0.001";
  const cur = String(currency || "VND").toUpperCase();
  let ethVal;
  if (cur === "ETH") {
    ethVal = num;
  } else if (cur === "USDT" || cur === "USD") {
    // Tỷ giá tham chiếu 1 ETH ~ 2,500 USDT, giới hạn an toàn cho Testnet
    ethVal = Math.min(Math.max(num / 2500, 0.0005), 0.05);
  } else {
    // Tỷ giá tham chiếu 1 ETH ~ 65,000,000 VND, giới hạn an toàn cho Testnet
    ethVal = Math.min(Math.max(num / 65000000, 0.0005), 0.05);
  }
  return ethVal.toFixed(6).replace(/\.?0+$/, "") || "0.001";
}

function getInjectedEthereum() {
  let ethereum = typeof window !== "undefined" ? window.ethereum : null;
  if (ethereum?.providers?.length) {
    ethereum = ethereum.providers.find((p) => p.isMetaMask) || ethereum;
  }
  return ethereum;
}

export function getNetworkNameByChainId(chainId, isMock = false) {
  if (isMock) return "Chế độ Demo (Mock Contract)";
  const id = Number(chainId);
  if (id === 11155111) return "Ethereum Sepolia";
  if (id === 31337 || id === 1337) return "Hardhat Localhost";
  if (id === 1) return "Ethereum Mainnet";
  return id ? `Chain #${id}` : "Chưa xác định";
}

export const useContract = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [chainId, setChainId] = useState(TARGET_CHAIN_ID);

  useEffect(() => {
    const ethereum = getInjectedEthereum();
    if (!ethereum) return undefined;

    let ignore = false;
    ethereum
      .request({ method: "eth_chainId" })
      .then((hexChainId) => {
        if (!ignore && hexChainId) {
          setChainId( parseInt(hexChainId, 16) );
        }
      })
      .catch(() => {});

    const handleChainChanged = (hexChainId) => {
      if (hexChainId) setChainId(parseInt(hexChainId, 16));
    };

    ethereum.on?.("chainChanged", handleChainChanged);
    return () => {
      ignore = true;
      ethereum.removeListener?.("chainChanged", handleChainChanged);
    };
  }, []);

  const ensureNetworkAndSigner = useCallback(async () => {
    // 1. Ưu tiên dùng Ví Hardhat tích hợp theo Role nếu người dùng đăng nhập qua Bộ chọn Ví Role trên web
    const builtinRole = getActiveBuiltinRoleWallet();
    if (builtinRole) {
      const rpcProvider = new JsonRpcProvider(LOCAL_HARDHAT_RPC_URL);
      const directSigner = new Wallet(builtinRole.privateKey, rpcProvider);
      const network = await rpcProvider.getNetwork();
      const detectedChainId = Number(network.chainId);
      setChainId(detectedChainId);
      return {
        provider: rpcProvider,
        signer: directSigner,
        chainId: detectedChainId,
        contract: new Contract(
          CONTRACT_ADDRESS,
          SHRIMP_MARKETPLACE_ABI,
          directSigner,
        ),
      };
    }

    // 2. Ngược lại sử dụng tiện ích mở rộng MetaMask trên trình duyệt
    const ethereum = getInjectedEthereum();
    if (!ethereum) {
      throw new Error(
        "Chưa chọn ví ký giao dịch. Hãy bấm 'Kết nối ví' trên góc phải để chọn Ví theo Role hoặc cài MetaMask.",
      );
    }

    await ethereum.request({ method: "eth_requestAccounts" });

    const currentHex = await ethereum.request({ method: "eth_chainId" });
    const currentDec = parseInt(currentHex, 16);

    if (TARGET_CHAIN_ID && currentDec !== TARGET_CHAIN_ID) {
      const targetHex = `0x${TARGET_CHAIN_ID.toString(16)}`;
      try {
        await ethereum.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: targetHex }],
        });
        setChainId(TARGET_CHAIN_ID);
      } catch (switchErr) {
        if (switchErr?.code === 4902 && TARGET_CHAIN_ID === 11155111) {
          await ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: "0xaa36a7",
                chainName: "Sepolia Test Network",
                nativeCurrency: { name: "SepoliaETH", symbol: "ETH", decimals: 18 },
                rpcUrls: ["https://rpc.sepolia.org"],
                blockExplorerUrls: ["https://sepolia.etherscan.io"],
              },
            ],
          });
          setChainId(11155111);
        } else if (
          switchErr?.code === 4902 &&
          (TARGET_CHAIN_ID === 31337 || TARGET_CHAIN_ID === 1337)
        ) {
          await ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: `0x${TARGET_CHAIN_ID.toString(16)}`,
                chainName: "ShrimpChain Hardhat Local",
                nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
                rpcUrls: ["http://127.0.0.1:8545"],
              },
            ],
          });
          setChainId(TARGET_CHAIN_ID);
        } else {
          throw switchErr;
        }
      }
    } else {
      setChainId(currentDec);
    }

    const provider = new BrowserProvider(ethereum);
    const signer = await provider.getSigner();
    const network = await provider.getNetwork();
    const detectedChainId = Number(network.chainId);

    return {
      provider,
      signer,
      chainId: detectedChainId,
      contract: new Contract(CONTRACT_ADDRESS, SHRIMP_MARKETPLACE_ABI, signer),
    };
  }, []);

  const getReadContract = useCallback(async () => {
    const builtinRole = getActiveBuiltinRoleWallet();
    const ethereum = getInjectedEthereum();
    if (builtinRole || !ethereum) {
      const rpcProvider = new JsonRpcProvider(LOCAL_HARDHAT_RPC_URL);
      return {
        provider: rpcProvider,
        contract: new Contract(
          CONTRACT_ADDRESS,
          SHRIMP_MARKETPLACE_ABI,
          rpcProvider,
        ),
      };
    }
    const provider = new BrowserProvider(ethereum);
    return {
      provider,
      contract: new Contract(CONTRACT_ADDRESS, SHRIMP_MARKETPLACE_ABI, provider),
    };
  }, []);

  const createLotListing = useCallback(
    async (lotId, metadataCid) => {
      try {
        setLoading(true);
        setError(null);
        const safeCid = String(metadataCid || `lot-${lotId}-metadata`).trim();

        if (IS_MOCK_CONTRACT) {
          await new Promise((r) => setTimeout(r, 900));
          return {
            hash: generateMockTxHash(lotId),
            blockNumber: 0,
            chainId: TARGET_CHAIN_ID,
            network: "mock",
            isMock: true,
          };
        }

        const { contract, chainId: activeChain } = await ensureNetworkAndSigner();
        const tx = await contract.createLot(BigInt(lotId), safeCid);
        const receipt = await tx.wait();
        return {
          hash: tx.hash,
          blockNumber: Number(receipt?.blockNumber || 0),
          chainId: activeChain,
          network: activeChain === 11155111 ? "sepolia" : activeChain === 31337 ? "hardhat" : String(activeChain),
          isMock: false,
          receipt,
        };
      } catch (err) {
        const friendly = parseWeb3Error(err);
        setError(friendly);
        const wrapped = new Error(friendly);
        wrapped.cause = err;
        throw wrapped;
      } finally {
        setLoading(false);
      }
    },
    [ensureNetworkAndSigner],
  );

  const registerOrderOnChain = useCallback(
    async (orderId, lotId, buyerAddress) => {
      try {
        setLoading(true);
        setError(null);

        if (IS_MOCK_CONTRACT) {
          await new Promise((r) => setTimeout(r, 600));
          return {
            hash: generateMockTxHash(orderId),
            blockNumber: 0,
            chainId: TARGET_CHAIN_ID,
            network: "mock",
            isMock: true,
          };
        }

        const { contract, signer, chainId: activeChain } = await ensureNetworkAndSigner();
        const resolvedBuyer = buyerAddress || (await signer.getAddress());

        try {
          const tx = await contract.registerOrder(
            BigInt(orderId),
            BigInt(lotId),
            resolvedBuyer,
          );
          const receipt = await tx.wait();
          return {
            hash: tx.hash,
            blockNumber: Number(receipt?.blockNumber || 0),
            chainId: activeChain,
            network: activeChain === 11155111 ? "sepolia" : activeChain === 31337 ? "hardhat" : String(activeChain),
            isMock: false,
            receipt,
          };
        } catch (regErr) {
          const msg = regErr?.reason || regErr?.shortMessage || regErr?.message || "";
          // Nếu đơn hàng đã được đăng ký on-chain ở lần thử trước, bỏ qua để tiến hành lockPayment
          if (/Order already exists/i.test(msg)) {
            return {
              hash: null,
              alreadyRegistered: true,
              chainId: activeChain,
              isMock: false,
            };
          }
          throw regErr;
        }
      } catch (err) {
        const friendly = parseWeb3Error(err);
        setError(friendly);
        const wrapped = new Error(friendly);
        wrapped.cause = err;
        throw wrapped;
      } finally {
        setLoading(false);
      }
    },
    [ensureNetworkAndSigner],
  );

  const lockPaymentOnChain = useCallback(
    async (orderId, amountEth) => {
      try {
        setLoading(true);
        setError(null);

        if (IS_MOCK_CONTRACT) {
          await new Promise((r) => setTimeout(r, 900));
          return {
            hash: generateMockTxHash(orderId),
            blockNumber: 0,
            chainId: TARGET_CHAIN_ID,
            network: "mock",
            isMock: true,
          };
        }

        const { contract, chainId: activeChain } = await ensureNetworkAndSigner();
        const value = parseEther(String(amountEth || "0.001"));
        const tx = await contract.lockPayment(BigInt(orderId), { value });
        const receipt = await tx.wait();
        return {
          hash: tx.hash,
          blockNumber: Number(receipt?.blockNumber || 0),
          chainId: activeChain,
          network: activeChain === 11155111 ? "sepolia" : activeChain === 31337 ? "hardhat" : String(activeChain),
          isMock: false,
          receipt,
        };
      } catch (err) {
        const friendly = parseWeb3Error(err);
        setError(friendly);
        const wrapped = new Error(friendly);
        wrapped.cause = err;
        throw wrapped;
      } finally {
        setLoading(false);
      }
    },
    [ensureNetworkAndSigner],
  );

  const releasePaymentOnChain = useCallback(
    async (orderId) => {
      try {
        setLoading(true);
        setError(null);

        if (IS_MOCK_CONTRACT) {
          await new Promise((r) => setTimeout(r, 850));
          return {
            hash: generateMockTxHash(orderId),
            blockNumber: 0,
            chainId: TARGET_CHAIN_ID,
            network: "mock",
            isMock: true,
          };
        }

        const { contract, chainId: activeChain } = await ensureNetworkAndSigner();
        const tx = await contract.releasePayment(BigInt(orderId));
        const receipt = await tx.wait();
        return {
          hash: tx.hash,
          blockNumber: Number(receipt?.blockNumber || 0),
          chainId: activeChain,
          network: activeChain === 11155111 ? "sepolia" : activeChain === 31337 ? "hardhat" : String(activeChain),
          isMock: false,
          receipt,
        };
      } catch (err) {
        const friendly = parseWeb3Error(err);
        setError(friendly);
        const wrapped = new Error(friendly);
        wrapped.cause = err;
        throw wrapped;
      } finally {
        setLoading(false);
      }
    },
    [ensureNetworkAndSigner],
  );

  const refundPaymentOnChain = useCallback(
    async (orderId) => {
      try {
        setLoading(true);
        setError(null);

        if (IS_MOCK_CONTRACT) {
          await new Promise((r) => setTimeout(r, 850));
          return {
            hash: generateMockTxHash(orderId),
            blockNumber: 0,
            chainId: TARGET_CHAIN_ID,
            network: "mock",
            isMock: true,
          };
        }

        const { contract, chainId: activeChain } = await ensureNetworkAndSigner();
        const tx = await contract.refundPayment(BigInt(orderId));
        const receipt = await tx.wait();
        return {
          hash: tx.hash,
          blockNumber: Number(receipt?.blockNumber || 0),
          chainId: activeChain,
          network: activeChain === 11155111 ? "sepolia" : activeChain === 31337 ? "hardhat" : String(activeChain),
          isMock: false,
          receipt,
        };
      } catch (err) {
        const friendly = parseWeb3Error(err);
        setError(friendly);
        const wrapped = new Error(friendly);
        wrapped.cause = err;
        throw wrapped;
      } finally {
        setLoading(false);
      }
    },
    [ensureNetworkAndSigner],
  );

  const claimAfterTimelockOnChain = useCallback(
    async (orderId) => {
      try {
        setLoading(true);
        setError(null);

        if (IS_MOCK_CONTRACT) {
          await new Promise((r) => setTimeout(r, 850));
          return {
            hash: generateMockTxHash(orderId),
            blockNumber: 0,
            chainId: TARGET_CHAIN_ID,
            network: "mock",
            isMock: true,
          };
        }

        const { contract, chainId: activeChain } = await ensureNetworkAndSigner();
        const tx = await contract.claimAfterTimelock(BigInt(orderId));
        const receipt = await tx.wait();
        return {
          hash: tx.hash,
          blockNumber: Number(receipt?.blockNumber || 0),
          chainId: activeChain,
          network: activeChain === 11155111 ? "sepolia" : activeChain === 31337 ? "hardhat" : String(activeChain),
          isMock: false,
          receipt,
        };
      } catch (err) {
        const friendly = parseWeb3Error(err);
        setError(friendly);
        const wrapped = new Error(friendly);
        wrapped.cause = err;
        throw wrapped;
      } finally {
        setLoading(false);
      }
    },
    [ensureNetworkAndSigner],
  );

  const getLotOnChain = useCallback(
    async (lotId) => {
      if (IS_MOCK_CONTRACT) {
        return {
          lotId: Number(lotId),
          farmer: ZERO_ADDRESS,
          metadataCid: "",
          createdAt: 0,
          isMock: true,
        };
      }
      const { contract } = await getReadContract();
      const res = await contract.getLot(BigInt(lotId));
      return {
        lotId: Number(res[0]),
        farmer: res[1],
        metadataCid: res[2],
        createdAt: Number(res[3]),
        isMock: false,
      };
    },
    [getReadContract],
  );

  const getEscrowOnChain = useCallback(
    async (orderId) => {
      if (IS_MOCK_CONTRACT) {
        return {
          orderId: Number(orderId),
          buyer: ZERO_ADDRESS,
          farmer: ZERO_ADDRESS,
          amountWei: 0n,
          amountEth: "0",
          status: 0,
          lockedAt: 0,
          isMock: true,
        };
      }
      const { provider, contract } = await getReadContract();
      try {
        const res = await contract.getEscrow(BigInt(orderId));
        return {
          orderId: Number(res[0]),
          buyer: res[1],
          farmer: res[2],
          amountWei: res[3],
          amountEth: formatEther(res[3] || 0n),
          status: Number(res[4]),
          lockedAt: res[5] !== undefined ? Number(res[5]) : 0,
          isMock: false,
        };
      } catch {
        const legacyContract = new Contract(
          CONTRACT_ADDRESS,
          LEGACY_ESCROW_ABI,
          provider,
        );
        const res = await legacyContract.getEscrow(BigInt(orderId));
        return {
          orderId: Number(res[0]),
          buyer: res[1],
          farmer: res[2],
          amountWei: res[3],
          amountEth: formatEther(res[3] || 0n),
          status: Number(res[4]),
          lockedAt: 0,
          isMock: false,
        };
      }
    },
    [getReadContract],
  );

  return {
    loading,
    error,
    isMockMode: IS_MOCK_CONTRACT,
    contractAddress: CONTRACT_ADDRESS,
    chainId,
    targetChainId: TARGET_CHAIN_ID,
    networkLabel: getNetworkNameByChainId(chainId, IS_MOCK_CONTRACT),
    createLotListing,
    registerOrderOnChain,
    lockPaymentOnChain,
    releasePaymentOnChain,
    refundPaymentOnChain,
    claimAfterTimelockOnChain,
    getLotOnChain,
    getEscrowOnChain,
    computeEscrowEthAmount,
  };
};
