const { execSync } = require("child_process");

const OWNER = "mezon-campus-studio";
const REPO = "mezon-campus-studio-06-2026-nhom-cclemon";

function createIssue({ title, body, assignee, assignees = [], milestone }) {
  console.log(`Creating: ${title}`);

  if (assignee) {
    assignees = [assignee];
  }

  const assigneeArgs = assignees.map((a) => `--assignee "${a}"`).join(" ");

  const cmd = `gh issue create --repo ${OWNER}/${REPO} --title "${title}" --body "${body}" --milestone "${milestone}" ${assigneeArgs}`;

  console.log(cmd);

  try {
    execSync(cmd, {
      stdio: "inherit",
      shell: true,
    });

    console.log("SUCCESS\n");
  } catch (err) {
    console.error("FAILED");
    console.error(err.message);
  }
}

const WEEK6 = "2026 Week 6";

/* =======================================================
                    WEEK 6 (SP1)
======================================================= */

createIssue({
  title: "Vẽ sơ đồ Use Case và Sequence Diagram cho toàn bộ luồng nghiệp vụ",
  body: "Phân tích yêu cầu nghiệp vụ, xác định Actor, Use Case và luồng xử lý chính. Vẽ Use Case Diagram và Sequence Diagram cho các chức năng: Đăng nhập ví, Đăng bán lô hàng, Marketplace, Đặt cọc, Giải ngân, Đánh giá, Quản trị.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK6,
});

createIssue({
  title: "Thiết kế ERD (Entity Relationship Diagram) cho MySQL",
  body: "Thiết kế các bảng users, shrimp_lots, orders, reviews, ai_analysis, ipfs_metadata, blockchain_records, escrow_transactions, lot_media. Khai báo PK, FK, Relationship và Enum trạng thái.",
  assignee: "TTTT0803",
  milestone: WEEK6,
});

createIssue({
  title: "Vẽ Wireframe cơ bản cho tất cả màn hình và popup",
  body: "Thiết kế Wireframe trên Figma cho Navbar, Seller Profile, Create Listing, Marketplace, Product Detail, Order History, Admin Dashboard và các Popup Upload.",
  assignee: "TTTT0803",
  milestone: WEEK6,
});

createIssue({
  title: "Khởi tạo Git, Next.js, TailwindCSS, cài đặt thư viện Frontend",
  body: "Tạo Repository GitHub, cấu hình nhánh main và develop, khởi tạo, cài TailwindCSS, ESLint, Prettier và cấu trúc thư mục dự án.",
  assignee: "KinhNguyenss",
  milestone: WEEK6,
});

createIssue({
  title: "Cài MySQL, cấu hình ORM (Prisma/Sequelize), Migration Database",
  body: "Cài MySQL, cấu hình Prisma/Sequelize, tạo migration đầu tiên, kết nối database và kiểm tra CRUD.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK6,
});

createIssue({
  title: "Khởi tạo Hardhat Project, cấu hình mạng Sepolia, OpenZeppelin",
  body: "Khởi tạo Hardhat Project, cài OpenZeppelin, cấu hình mạng Sepolia, MetaMask, RPC và ví deploy.",
  assignee: "KinhNguyenss",
  milestone: WEEK6,
});

createIssue({
  title: "Thu thập dữ liệu và gán nhãn bằng Roboflow",
  body: "Thu thập video, hình ảnh tôm từ nguồn mở, upload lên Roboflow, tạo Project và gán nhãn theo từng loại dữ liệu.",
  assignee: "TTTT0803",
  milestone: WEEK6,
});

createIssue({
  title: "Huấn luyện mô hình YOLO trên Colab/Kaggle",
  body: "Huấn luyện mô hình YOLO trên Colab/Kaggle, đánh giá Accuracy, Precision, Recall, xuất file trọng số (best.pt).",
  assignee: "TTTT0803",
  milestone: WEEK6,
});

createIssue({
  title: "Viết AI Core Logic phân tích video và xuất kết quả JSON",
  body: "Viết chương trình nhận video, chạy YOLO, đếm số lượng tôm, xuất kết quả JSON gồm shrimpCount, averageSize, confidence.",
  assignee: "TTTT0803",
  milestone: WEEK6,
});

console.log("===== WEEK 6 DONE =====");
const WEEK7 = "2026 Week 7";

/* =======================================================
                    WEEK 7 (SP2)
======================================================= */

createIssue({
  title: "Dựng Navbar và nút Connect Wallet",
  body: "Thiết kế Navbar, hiển thị trạng thái đăng nhập, kết nối MetaMask, hiển thị địa chỉ ví sau khi kết nối.",
  assignee: "TTTT0803",
  milestone: WEEK7,
});

createIssue({
  title: "Viết API GET /api/auth/nonce (Sinh Nonce xác thực ví)",
  body: "Tạo API sinh nonce ngẫu nhiên, lưu vào bảng users, trả về cho Frontend để ký bằng MetaMask.",
  assignee: "KinhNguyenss",
  milestone: WEEK7,
});

createIssue({
  title: "Viết API POST /api/auth/verify (Xác thực MetaMask, trả JWT)",
  body: "Nhận walletAddress và signature, xác thực chữ ký MetaMask, tạo JWT, trả thông tin người dùng và phân quyền.",
  assignee: "KinhNguyenss",
  milestone: WEEK7,
});

createIssue({
  title: "Viết Middleware kiểm tra JWT Token và Role",
  body: "Viết Middleware kiểm tra JWT hợp lệ và phân quyền ADMIN, FARMER, BUYER trước khi truy cập API.",
  assignee: "KinhNguyenss",
  milestone: WEEK7,
});

createIssue({
  title: "Lưu JWT, tạo Private Route và xử lý Authentication",
  body: "Lưu JWT vào Cookie hoặc LocalStorage, kiểm tra Token trước khi truy cập các trang yêu cầu đăng nhập, tự động chuyển hướng khi chưa đăng nhập.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK7,
});

createIssue({
  title: "Dựng màn hình Seller Profile",
  body: "Thiết kế form nhập Company, Phone, Country, Tax Code, Business Code và validate dữ liệu.",
  assignee: "TTTT0803",
  milestone: WEEK7,
});

createIssue({
  title: "Viết API POST /api/users/profile",
  body: "Nhận dữ liệu từ form, cập nhật thông tin Farmer vào bảng users, trả kết quả sau khi lưu thành công.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK7,
});

createIssue({
  title: "Kết nối Form Seller Profile với API",
  body: "Gọi API cập nhật hồ sơ, hiển thị Loading, Success, Error và cập nhật giao diện sau khi lưu.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK7,
});

createIssue({
  title: "Dựng Popup Upload giấy chứng nhận PDF",
  body: "Thiết kế Popup upload giấy chứng nhận PDF, xem trước tên file, xóa và chọn lại file.",
  assignee: "TTTT0803",
  milestone: WEEK7,
});

createIssue({
  title: "Dựng Form Upload Video và Hình ảnh",
  body: "Thiết kế giao diện Upload Video, Hình ảnh, kéo thả (Drag & Drop), xem trước file trước khi gửi.",
  assignee: "TTTT0803",
  milestone: WEEK7,
});

createIssue({
  title: "Viết API POST /api/upload (Upload Pinata IPFS)",
  body: "Nhận file từ Frontend, kiểm tra định dạng và dung lượng, upload lên Pinata IPFS, lưu CID vào ipfs_metadata.",
  assignee: "KinhNguyenss",
  milestone: WEEK7,
});

createIssue({
  title: "Viết API POST /api/ai/analyze (Gọi AI Service)",
  body: "Gọi AI Service xử lý video, nhận kết quả đếm tôm, kích cỡ và lưu vào bảng ai_analysis.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK7,
});

createIssue({
  title: "Hiển thị kết quả AI trên giao diện",
  body: "Hiển thị số lượng tôm, kích cỡ trung bình, độ chính xác AI và cho phép Farmer xác nhận kết quả.",
  assignee: "TTTT0803",
  milestone: WEEK7,
});

createIssue({
  title: "Dựng Form nhập mô tả lô hàng",
  body: "Thiết kế form nhập tiêu đề, loại tôm, số lượng, giá, ngày thu hoạch, mô tả và thông tin xuất khẩu.",
  assignee: "TTTT0803",
  milestone: WEEK7,
});

createIssue({
  title: "Viết API POST /api/lots",
  body: "Lưu toàn bộ thông tin lô hàng, liên kết với CID, AI Analysis và Farmer vào bảng shrimp_lots.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK7,
});

createIssue({
  title: "Viết Struct Lot, Enum Status và Events",
  body: "Khai báo Struct Lot, Enum trạng thái và Event ListingCreated trong Smart Contract.",
  assignee: "KinhNguyenss",
  milestone: WEEK7,
});

createIssue({
  title: "Viết hàm createListing()",
  body: "Tạo hàm ghi CID, Farmer, số lượng và trạng thái lên Blockchain, phát Event sau khi thành công.",
  assignee: "KinhNguyenss",
  milestone: WEEK7,
});

createIssue({
  title: "Tích hợp Ethers.js gọi createListing()",
  body: "Kết nối MetaMask, gọi hàm createListing(), hiển thị Transaction Hash và trạng thái giao dịch.",
  assignee: "KinhNguyenss",
  milestone: WEEK7,
});

console.log("===== WEEK 7 DONE =====");
const WEEK8 = "2026 Week 8";

/* =======================================================
                    WEEK 8 (SP3)
======================================================= */

createIssue({
  title: "Dựng màn hình Marketplace",
  body: "Thiết kế giao diện Grid hiển thị danh sách lô hàng, Sidebar Filter, Search Box và phân trang.",
  assignee: "TTTT0803",
  milestone: WEEK8,
});

createIssue({
  title: "Viết API GET /api/lots (Pagination + Filter + Search)",
  body: "Truy vấn MySQL hỗ trợ tìm kiếm theo từ khóa, lọc theo loại tôm, giá, tiêu chuẩn và phân trang.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK8,
});

createIssue({
  title: "Hiển thị danh sách lô hàng từ API",
  body: "Gọi API, render danh sách sản phẩm, hiển thị Loading, Empty State và phân trang.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK8,
});

createIssue({
  title: "Dựng màn hình Lot Detail",
  body: "Thiết kế giao diện hiển thị video, hình ảnh, thông tin AI, chứng nhận, trạng thái Blockchain và nút Mua ngay.",
  assignee: "TTTT0803",
  milestone: WEEK8,
});

createIssue({
  title: "Viết API GET /api/lots/:id",
  body: "Lấy thông tin chi tiết lô hàng từ MySQL, CID từ Blockchain và dữ liệu IPFS để trả về Frontend.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK8,
});

createIssue({
  title: "Hiển thị dữ liệu MySQL + Blockchain + IPFS",
  body: "Kết hợp dữ liệu từ API để hiển thị đầy đủ thông tin lô hàng trên một màn hình.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK8,
});

createIssue({
  title: "Viết hàm deposit()",
  body: "Viết hàm nhận tiền ký quỹ từ Buyer, khóa tiền trong Smart Contract và cập nhật trạng thái Locked.",
  assignee: "KinhNguyenss",
  milestone: WEEK8,
});

createIssue({
  title: 'Tích hợp Ethers.js xử lý nút "Mua ngay"',
  body: "Gọi deposit() bằng MetaMask, hiển thị tiến trình giao dịch và kết quả sau khi thành công.",
  assignee: "TTTT0803",
  milestone: WEEK8,
});

createIssue({
  title: "Viết Blockchain Event Listener",
  body: "Lắng nghe Event từ Smart Contract (ListingCreated, Deposit, Release, Refund), xử lý khi có giao dịch mới.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK8,
});

createIssue({
  title: "Cập nhật bảng orders và escrow_transactions sau Event",
  body: "Sau khi nhận Event, cập nhật trạng thái đơn hàng và giao dịch ký quỹ trong MySQL.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK8,
});

console.log("===== WEEK 8 DONE =====");
const WEEK9 = "2026 Week 9";

/* =======================================================
                    WEEK 9 (SP4)
======================================================= */

createIssue({
  title: "Dựng màn hình Order History",
  body: "Thiết kế giao diện hiển thị danh sách đơn hàng theo trạng thái và vai trò Buyer/Farmer.",
  assignee: "TTTT0803",
  milestone: WEEK9,
});

createIssue({
  title: "Viết API GET /api/orders",
  body: "Lấy danh sách đơn hàng của người dùng, hỗ trợ lọc theo trạng thái và phân trang.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK9,
});

createIssue({
  title: "Viết hàm releaseFunds()",
  body: "Viết hàm giải ngân tiền ký quỹ cho Farmer khi Buyer xác nhận đã nhận hàng.",
  assignee: "KinhNguyenss",
  milestone: WEEK9,
});

createIssue({
  title: 'Tích hợp Ethers.js xử lý nút "Đã nhận hàng"',
  body: "Gọi releaseFunds() qua MetaMask, cập nhật trạng thái giao dịch sau khi thành công.",
  assignee: "TTTT0803",
  milestone: WEEK9,
});

createIssue({
  title: "Viết logic Time-lock (block.timestamp)",
  body: "Kiểm tra thời gian trong Smart Contract, nếu quá hạn thì cho phép Farmer giải ngân theo điều kiện Time-lock.",
  assignee: "KinhNguyenss",
  milestone: WEEK9,
});

createIssue({
  title: "Dựng Form đánh giá",
  body: "Thiết kế form đánh giá 1–5 sao, nhập bình luận và chỉ cho phép đánh giá sau khi đơn hàng hoàn thành.",
  assignee: "TTTT0803",
  milestone: WEEK9,
});

createIssue({
  title: "Viết API POST /api/reviews",
  body: "Lưu đánh giá vào bảng reviews, liên kết với orders và Buyer, cập nhật điểm đánh giá của Farmer.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK9,
});

createIssue({
  title: "Dựng màn hình Admin Dashboard",
  body: "Thiết kế Dashboard gồm biểu đồ thống kê, bảng User, bảng Lô hàng, bảng Giao dịch.",
  assignee: "TTTT0803",
  milestone: WEEK9,
});

createIssue({
  title: "Viết Dashboard Aggregate API",
  body: "Thống kê tổng số User, Farmer, Buyer, Lots, Orders, Doanh thu, số giao dịch và trả dữ liệu cho Dashboard.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK9,
});

createIssue({
  title: "Viết API PUT /api/admin/lots/:id/hide",
  body: "Cập nhật trạng thái lô hàng thành Hidden, ẩn khỏi Marketplace nhưng không xóa dữ liệu.",
  assignee: "Code-by-Zynn205",
  milestone: WEEK9,
});

createIssue({
  title: "Viết hàm refund()",
  body: "Viết hàm hoàn tiền từ Escrow về Buyer khi xảy ra tranh chấp hoặc Admin xử lý hoàn tiền.",
  assignee: "KinhNguyenss",
  milestone: WEEK9,
});

createIssue({
  title: "Tích hợp Ethers.js xử lý nút Refund",
  body: "Gọi refund() bằng MetaMask, hiển thị trạng thái hoàn tiền và Transaction Hash.",
  assignee: "TTTT0803",
  milestone: WEEK9,
});

createIssue({
  title: "Viết Unit Test và Deploy Smart Contract lên Sepolia",
  body: "Viết Unit Test cho tất cả hàm Smart Contract, kiểm tra các trường hợp thành công/thất bại, deploy lên Sepolia Testnet.",
  assignee: "KinhNguyenss",
  milestone: WEEK9,
});

createIssue({
  title: "Kiểm thử End-to-End toàn bộ hệ thống và Fix Bug",
  body: "Kiểm thử toàn bộ quy trình: Đăng nhập → Đăng bán → AI → IPFS → Blockchain → Marketplace → Đặt cọc → Giải ngân → Đánh giá → Admin, ghi nhận và sửa lỗi.",
  assignee: "KinhNguyenss",
  milestone: WEEK9,
});

createIssue({
  title: "Quay video Demo và chuẩn bị Slide thuyết trình",
  body: "Chuẩn bị kịch bản demo, quay video toàn bộ chức năng, hoàn thiện slide giới thiệu, kiến trúc hệ thống và kết quả đạt được.",
  assignee: "KinhNguyenss",
  milestone: WEEK9,
});

console.log("===== WEEK 9 DONE =====");
console.log("🎉 ALL ISSUES CREATED SUCCESSFULLY!");
