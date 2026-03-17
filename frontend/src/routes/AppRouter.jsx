import { Route, Routes } from "react-router-dom";

import PublicLayout from "../components/layout/PublicLayout";
import ProtectedRoute from "../components/routes/ProtectedRoute";
import Dashboard from "../pages/admin/Dashboard";
import CashierHome from "../pages/cashier/CashierHome";
import CheckoutPage from "../pages/public/Checkout";
import EventDetail from "../pages/public/EventDetail";
import EventList from "../pages/public/EventList";
import Home from "../pages/public/Home";
import Login from "../pages/public/Login";
import MyTickets from "../pages/public/MyTickets";
import NotFound from "../pages/public/NotFound";
import OrderConfirmation from "../pages/public/OrderConfirmation";
import Register from "../pages/public/Register";
import Scanner from "../pages/scanner/Scanner";

function AppRouter() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/eventos/:categoria" element={<EventList />} />
        <Route path="/evento/:slug" element={<EventDetail />} />
        <Route path="/checkout/:slug" element={<CheckoutPage />} />
        <Route path="/confirmacion/:orderNumber" element={<OrderConfirmation />} />
        <Route
          path="/mis-tickets"
          element={
            <ProtectedRoute roles={["CUSTOMER", "ADMIN", "SUPER_ADMIN"]}>
              <MyTickets />
            </ProtectedRoute>
          }
        />
      </Route>
      <Route path="/login" element={<Login />} />
      <Route path="/registro" element={<Register />} />
      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={["ADMIN", "SUPER_ADMIN"]}>
            <Dashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/cashier"
        element={
          <ProtectedRoute roles={["CASHIER", "ADMIN", "SUPER_ADMIN"]}>
            <CashierHome />
          </ProtectedRoute>
        }
      />
      <Route
        path="/scanner"
        element={
          <ProtectedRoute roles={["VALIDATOR", "ADMIN", "SUPER_ADMIN"]}>
            <Scanner />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default AppRouter;
