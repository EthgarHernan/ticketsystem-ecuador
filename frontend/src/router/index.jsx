import { lazy, Suspense } from "react";
import { Outlet, Route, Routes } from "react-router-dom";

import PublicLayout from "../components/layout/PublicLayout";
import PageFallback, { withSuspense } from "../components/shared/LazyPage";
import ProtectedRoute from "../components/shared/ProtectedRoute";
import AccountingLayout from "../layouts/AccountingLayout";
import AdminLayout from "../layouts/AdminLayout";
import CashierLayout from "../layouts/CashierLayout";
import LoginPage from "../pages/auth/LoginPage";
import ForbiddenPage from "../pages/errors/ForbiddenPage";
import NotFoundPage from "../pages/errors/NotFoundPage";

const DashboardPage = lazy(() => import("../pages/admin/DashboardPage"));
const AuditLogPage = lazy(() => import("../pages/admin/AuditLogPage"));
const ErrorCatalogPage = lazy(() => import("../pages/admin/ErrorCatalogPage"));
const EventFormPage = lazy(() => import("../pages/admin/EventFormPage"));
const EventsListPage = lazy(() => import("../pages/admin/EventsListPage"));
const OrderDetailPage = lazy(() => import("../pages/admin/OrderDetailPage"));
const OrdersListPage = lazy(() => import("../pages/admin/OrdersListPage"));
const SettingsPage = lazy(() => import("../pages/admin/SettingsPage"));
const TransfersPendingPage = lazy(() => import("../pages/admin/TransfersPendingPage"));
const UserFormPage = lazy(() => import("../pages/admin/UserFormPage"));
const UsersListPage = lazy(() => import("../pages/admin/UsersListPage"));
const CustomersListPage = lazy(() => import("../pages/admin/CustomersListPage"));

const ChangePasswordPage = lazy(() => import("../pages/auth/ChangePasswordPage"));
const ForgotPasswordPage = lazy(() => import("../pages/auth/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("../pages/auth/ResetPasswordPage"));

const AccountingDashboardPage = lazy(() => import("../pages/accounting/DashboardPage"));
const CashShiftsPage = lazy(() => import("../pages/accounting/CashShiftsPage"));
const InvoicesPage = lazy(() => import("../pages/accounting/InvoicesPage"));
const SalesReportPage = lazy(() => import("../pages/accounting/SalesReportPage"));

const CashierHome = lazy(() => import("../pages/cashier/CashierHome"));
const CashierSalePage = lazy(() => import("../pages/cashier/CashierSalePage"));
const CashierShiftPage = lazy(() => import("../pages/cashier/CashierShiftPage"));

const CustomerLayout = lazy(() => import("../layouts/CustomerLayout"));
const AccountPage = lazy(() => import("../pages/customer/AccountPage"));
const CustomerOrdersPage = lazy(() => import("../pages/customer/OrdersPage"));
const CustomerTicketsPage = lazy(() => import("../pages/customer/TicketsPage"));
const CustomerInvoicesPage = lazy(() => import("../pages/customer/InvoicesPage"));
const PreferencesPage = lazy(() => import("../pages/customer/PreferencesPage"));

const CheckoutPage = lazy(() => import("../pages/public/Checkout"));
const EventDetail = lazy(() => import("../pages/public/EventDetail"));
const EventList = lazy(() => import("../pages/public/EventList"));
const Home = lazy(() => import("../pages/public/Home"));
const MyTickets = lazy(() => import("../pages/public/MyTickets"));
const OrderConfirmation = lazy(() => import("../pages/public/OrderConfirmation"));
const Register = lazy(() => import("../pages/public/Register"));

const Scanner = lazy(() => import("../pages/scanner/Scanner"));

function PlaceholderPage({ title }) {
  return (
    <div className="p-8 text-center">
      <h1 className="text-2xl font-bold text-ink">{title}</h1>
      <p className="mt-2 text-textMuted">En construccion</p>
    </div>
  );
}

export default function AppRouter() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/change-password" element={withSuspense(ChangePasswordPage)} />
        <Route path="/forgot-password" element={withSuspense(ForgotPasswordPage)} />
        <Route path="/reset-password" element={withSuspense(ResetPasswordPage)} />
        <Route path="/403" element={<ForbiddenPage />} />

        <Route element={<PublicLayout />}>
          <Route path="/" element={withSuspense(Home)} />
          <Route path="/eventos" element={withSuspense(EventList)} />
          <Route path="/eventos/:categoria" element={withSuspense(EventList)} />
          <Route path="/evento/:slug" element={withSuspense(EventDetail)} />
          <Route path="/checkout/:orderNumber" element={withSuspense(CheckoutPage)} />
          <Route path="/checkout/:slug" element={withSuspense(CheckoutPage)} />
          <Route path="/orden/:orderNumber" element={withSuspense(OrderConfirmation)} />
          <Route path="/confirmacion/:orderNumber" element={withSuspense(OrderConfirmation)} />
          <Route path="/registro" element={withSuspense(Register)} />
          <Route element={<ProtectedRoute requiredRole={["CUSTOMER", "ADMIN", "SUPER_ADMIN"]} />}>
            <Route path="/mis-tickets" element={withSuspense(MyTickets)} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute requiredRole={["SUPER_ADMIN", "ADMIN"]} />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={withSuspense(DashboardPage)} />
            <Route path="eventos" element={withSuspense(EventsListPage)} />
            <Route path="eventos/nuevo" element={withSuspense(EventFormPage)} />
            <Route path="eventos/:id/editar" element={withSuspense(EventFormPage)} />
            <Route path="ordenes" element={withSuspense(OrdersListPage)} />
            <Route path="ordenes/:id" element={withSuspense(OrderDetailPage)} />
            <Route path="transferencias" element={withSuspense(TransfersPendingPage)} />
            <Route path="usuarios" element={withSuspense(UsersListPage)} />
            <Route path="usuarios/nuevo" element={withSuspense(UserFormPage)} />
            <Route path="usuarios/:id/editar" element={withSuspense(UserFormPage)} />
            <Route path="clientes" element={withSuspense(CustomersListPage)} />
            <Route path="taxonomias" element={<PlaceholderPage title="Taxonomias" />} />
            <Route path="venues" element={<PlaceholderPage title="Venues" />} />
            <Route path="auditoria" element={withSuspense(AuditLogPage)} />
            <Route path="configuracion" element={withSuspense(SettingsPage)} />
            <Route path="errores" element={withSuspense(ErrorCatalogPage)} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute requiredRole={["ACCOUNTING", "SUPER_ADMIN", "ADMIN"]} />}>
          <Route path="/accounting" element={<AccountingLayout />}>
            <Route index element={withSuspense(AccountingDashboardPage)} />
            <Route path="ventas" element={withSuspense(SalesReportPage)} />
            <Route path="facturas" element={withSuspense(InvoicesPage)} />
            <Route path="caja" element={withSuspense(CashShiftsPage)} />
            <Route path="gastos" element={<PlaceholderPage title="Gastos" />} />
            <Route path="journal" element={<PlaceholderPage title="Libro Diario" />} />
            <Route path="reportes" element={<PlaceholderPage title="Reportes" />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute requiredRole={["CASHIER", "BOX_OFFICE_MGR", "ADMIN", "SUPER_ADMIN"]} />}>
          <Route path="/cashier" element={<CashierLayout />}>
            <Route index element={withSuspense(CashierHome)} />
            <Route path="venta" element={withSuspense(CashierSalePage)} />
            <Route path="turno" element={withSuspense(CashierShiftPage)} />
          </Route>
          <Route path="/box-office" element={<PlaceholderPage title="Jefe de Cajas" />} />
        </Route>

        <Route element={<ProtectedRoute requiredRole={["VALIDATOR", "CASHIER", "BOX_OFFICE_MGR", "ADMIN", "SUPER_ADMIN"]} />}>
          <Route path="/scanner" element={withSuspense(Scanner)} />
        </Route>

        <Route element={<ProtectedRoute requiredRole={["CUSTOMER", "ADMIN", "SUPER_ADMIN"]} />}>
          <Route path="/mi-cuenta" element={withSuspense(CustomerLayout)}>
            <Route index element={withSuspense(AccountPage)} />
            <Route path="ordenes" element={withSuspense(CustomerOrdersPage)} />
            <Route path="tickets" element={withSuspense(CustomerTicketsPage)} />
            <Route path="facturas" element={withSuspense(CustomerInvoicesPage)} />
            <Route path="preferencias" element={withSuspense(PreferencesPage)} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
