// src/api/axiosInstance.js
// TODO: Tạo Axios instance với baseURL từ env
// - Tự động gắn JWT token vào header Authorization từ localStorage
// - Interceptor response: nếu 401 → clear token → redirect login
import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000",
  headers: { "Content-Type": "application/json" },
});

// =====================================================================
// BƯỚC 2: TỰ ĐỘNG GẮN TOKEN (VÉ) VÀO MỌI API GỬI LÊN SERVER
// =====================================================================
// Request interceptor: Trước khi một API bay từ Frontend lên Backend, nó sẽ chạy qua đây.
api.interceptors.request.use((config) => {
  // Lấy vé (Token) từ két sắt (LocalStorage) ra
  const token = localStorage.getItem("token");

  if (token) {
    // Nếu có vé, nhét vé vào phong bì (Header Authorization) của API
    // Chữ 'Bearer ' là tiêu chuẩn bắt buộc khi gửi Token JWT
    config.headers.Authorization = `Bearer ${token}`;
  }

  // Cho phép API tiếp tục bay đi
  return config;
});

// =====================================================================
// BƯỚC XỬ LÝ LỖI: KHI SERVER TỪ CHỐI VÉ (VÉ HẾT HẠN HOẶC SAI)
// =====================================================================
// Response interceptor: Khi Backend trả kết quả về Frontend, nó sẽ chạy qua đây.
api.interceptors.response.use(
  (response) => response, // Nếu gọi API thành công thì cứ trả dữ liệu về bình thường
  (error) => {
    // Nếu Backend báo lỗi 401 (Unauthorized - Không có quyền / Lỗi Token)
    if (error.response?.status === 401) {
      // 1. Xóa cái vé bị lỗi hoặc hết hạn trong két sắt đi
      localStorage.removeItem("token");
      // 2. Đá người dùng văng ra ngoài trang chủ để họ đăng nhập lại
      window.location.href = "/";
    }
    // Trả lỗi về cho nơi gọi API để họ biết mà hiển thị báo lỗi đỏ đỏ trên màn hình
    return Promise.reject(error);
  },
);

export default api;
