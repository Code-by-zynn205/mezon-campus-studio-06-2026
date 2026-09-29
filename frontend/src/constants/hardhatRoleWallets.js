// src/constants/hardhatRoleWallets.js
// Bộ 5 ví Hardhat Localhost (Chain ID 31337 — mỗi ví có sẵn 10,000 ETH) khớp 100% với Neon DB seed.js.
// Cho phép đăng nhập chữ ký EIP-191 thật và ký giao dịch Smart Contract trực tiếp tới http://127.0.0.1:8545
// ngay trên trình duyệt mà không cần cài tiện ích mở rộng MetaMask.

export const BUILTIN_WALLET_STORAGE_KEY = "shrimpchain_builtin_role";
export const LOCAL_HARDHAT_RPC_URL =
  import.meta.env?.VITE_RPC_URL || "http://127.0.0.1:8545";

export const HARDHAT_ROLE_WALLETS = [
  {
    key: "admin",
    roleBadge: "ADMIN",
    badgeClass: "bg-slate-900 text-white",
    title: "Quản trị viên Sàn (Admin)",
    org: "Ban Quản Trị Sàn Thủy Sản ShrimpChain",
    desc: "Truy cập /admin, Kho Bằng chứng Giá 5h Sáng, duyệt Farmer & xử lý tranh chấp Escrow.",
    defaultRoute: "/admin",
    address: "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266",
    privateKey:
      "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  },
  {
    key: "farmer1",
    roleBadge: "FARMER",
    badgeClass: "bg-emerald-600 text-white",
    title: "Chủ trại Tôm Thương Phẩm (Farmer #1)",
    org: "Công ty CP Thủy Sản Công Nghệ Cao Bạc Liêu Xanh",
    desc: "Đăng bán lô tôm (/sell), chạy Chuỗi 3 AI phân loại – đếm – gán giá & xác nhận giao hàng.",
    defaultRoute: "/sell/manage",
    address: "0x70997970c51812dc3a010c7d01b50e0d17dc79c8",
    privateKey:
      "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  },
  {
    key: "farmer2",
    roleBadge: "FARMER · PL",
    badgeClass: "bg-teal-600 text-white",
    title: "Trại Tôm Giống Post-Larvae (Farmer #2)",
    org: "Trung Tâm Giống Thủy Sản Quốc Gia Ninh Thuận SPF",
    desc: "Chuyên đăng bán & kiểm định khay tôm giống Post-Larvae PL8–PL16 siêu nhỏ.",
    defaultRoute: "/sell/manage",
    address: "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc",
    privateKey:
      "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
  },
  {
    key: "buyer1",
    roleBadge: "BUYER",
    badgeClass: "bg-sky-600 text-white",
    title: "Doanh nghiệp Thu mua / Thương lái (Buyer)",
    org: "Công ty TNHH Chế Biến Xuất Khẩu Thủy Sản Á Đông",
    desc: "Đặt mua lô tôm B2B, khóa thanh toán ký quỹ Smart Escrow, nghiệm thu & giải ngân.",
    defaultRoute: "/marketplace",
    address: "0x90f79bf6eb2c4f870365e785982e1f101e93b906",
    privateKey:
      "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6",
  },
  {
    key: "applicant1",
    roleBadge: "USER · CHỜ DUYỆT",
    badgeClass: "bg-amber-500 text-white",
    title: "Tài khoản đang chờ duyệt lên Farmer",
    org: "HTX Tôm Sinh Thái Rừng Ngập Mặn Năm Căn",
    desc: "Dùng để demo luồng nộp hồ sơ nâng cấp Farmer và chuyển qua Admin bấm phê duyệt.",
    defaultRoute: "/profile",
    address: "0x15d34aaf54267db7d7c367839aaf71a00a2c6a65",
    privateKey:
      "0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a",
  },
];

export function getActiveBuiltinRoleWallet() {
  if (typeof window === "undefined") return null;
  const savedKey = localStorage.getItem(BUILTIN_WALLET_STORAGE_KEY);
  if (!savedKey) return null;
  return HARDHAT_ROLE_WALLETS.find((w) => w.key === savedKey) || null;
}
