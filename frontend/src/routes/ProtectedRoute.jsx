// src/routes/ProtectedRoute.jsx

import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

// =====================================================================
// BƯỚC 3: BẢO VỆ TRANG (CHỈ CHO PHÉP VÀO KHI ĐÃ ĐĂNG NHẬP)
// =====================================================================
export default function ProtectedRoute() {
    // Gọi hook useAuth để lấy thông tin xem user đã đăng nhập (có token hợp lệ) chưa
    const { isAuthenticated } = useAuth();

    // KIỂM TRA ĐIỀU KIỆN
    if (!isAuthenticated) {
        // Nếu isAuthenticated là false (tức là CHƯA đăng nhập hoặc token đã hết hạn)
        // Dùng thẻ <Navigate> của React Router để "đá" người dùng văng về trang chủ ("/")
        // replace = true nghĩa là ghi đè lịch sử trình duyệt, người dùng bấm Back sẽ không quay lại trang bị chặn được nữa.
        return <Navigate to="/" replace />;
    }

    // NẾU ĐÃ ĐĂNG NHẬP THÀNH CÔNG
    // Thẻ <Outlet /> giống như cái cổng mở ra, cho phép React tiếp tục hiển thị trang mà người dùng muốn vào (ví dụ: /profile, /sell)
    return <Outlet />;
}