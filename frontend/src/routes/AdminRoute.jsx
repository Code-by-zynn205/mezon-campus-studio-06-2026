import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

export default function AdminRoute() {

    const { isAuthenticated, user, isLoading } = useAuth();

    // Đợi kiểm tra đăng nhập
    if (isLoading) {
        return <h2>Loading...</h2>;
    }

    // Chưa đăng nhập
    if (!isAuthenticated) {
        return <Navigate to="/" replace />;
    }

    // Không phải Admin
    if (user?.role !== "admin") {
        return <Navigate to="/" replace />;
    }

    // Là Admin
    return <Outlet />;
}