// src/App.jsx
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import OceanBackdrop from "./components/layout/OceanBackdrop";
import Navbar from "./components/layout/Navbar";
import Footer from "./components/layout/Footer";

import HomePage from "./pages/HomePage";
import SellPage from "./pages/SellPage";
import FarmerLotsPage from "./pages/FarmerLotsPage";
import LotProgressPage from "./pages/LotProgressPage";
import EditLotPage from "./pages/EditLotPage";
import MarketplacePage from "./pages/MarketplacePage";
import LotDetailPage from "./pages/LotDetailPage";
import OrderHistoryPage from "./pages/OrderHistoryPage";
import AdminDashboardPage from "./pages/AdminDashboardPage";
import ProfilePage from "./pages/ProfilePage";

import ProtectedRoute from "./routes/ProtectedRoute";
import RoleRouter from "./routes/RoleRoute";

function App() {
  return (
    <BrowserRouter>
      {/* Living Crystal Ocean Lagoon backdrop across the entire application */}
      <OceanBackdrop variant="ambient" />

      <div className="relative z-10 flex min-h-screen flex-col">
        <Navbar />

        <main className="flex-1">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/marketplace" element={<MarketplacePage />} />
            <Route path="/lots/:id" element={<LotDetailPage />} />

            <Route element={<ProtectedRoute />}>
              <Route path="/profile" element={<ProfilePage />} />

              <Route element={<RoleRouter allowedRoles={["FARMER"]} />}>
                <Route path="/sell" element={<Navigate to="/sell/manage" replace />} />
                <Route path="/sell/manage" element={<FarmerLotsPage />} />
                <Route
                  path="/sell/listing/:id"
                  element={<LotProgressPage />}
                />
                <Route path="/sell/lots/:id/edit" element={<EditLotPage />} />
              </Route>

              <Route
                element={
                  <RoleRouter allowedRoles={["BUYER", "FARMER", "USER"]} />
                }
              >
                <Route path="/orders" element={<OrderHistoryPage />} />
              </Route>

              <Route element={<RoleRouter allowedRoles={["ADMIN"]} />}>
                <Route path="/admin" element={<AdminDashboardPage />} />
              </Route>
            </Route>
          </Routes>
        </main>

        <Footer />
      </div>
    </BrowserRouter>
  );
}

export default App;
