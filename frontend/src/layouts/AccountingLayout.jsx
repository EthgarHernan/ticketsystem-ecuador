import { BarChart3, BookOpenText, FileSpreadsheet, Wallet, LayoutDashboard, Receipt, Settings2, ArrowLeft } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";

import AppShell from "../components/shared/AppShell";
import { useAuth } from "../hooks/useAuth";

const menuItems = [
  { label: "Dashboard", icon: LayoutDashboard, path: "/accounting" },
  { label: "Ventas", icon: BarChart3, path: "/accounting/ventas" },
  { label: "Facturas SRI", icon: Receipt, path: "/accounting/facturas" },
  { label: "Cierres caja", icon: Wallet, path: "/accounting/caja" },
  { label: "Gastos", icon: Settings2, path: "/accounting/gastos" },
  { label: "Libro diario", icon: BookOpenText, path: "/accounting/journal" },
  { label: "Reportes", icon: FileSpreadsheet, path: "/accounting/reportes" },
];

function SidebarLink({ item }) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.path}
      end={item.path === "/accounting"}
      className={({ isActive }) =>
        [
          "flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition",
          isActive ? "bg-white text-ink shadow-soft" : "text-white/72 hover:bg-white/10 hover:text-white",
        ].join(" ")
      }
    >
      <Icon className="h-4 w-4" />
      <span>{item.label}</span>
    </NavLink>
  );
}

export default function AccountingLayout() {
  const { hasRole } = useAuth();
  const canSeeAdmin = hasRole("ADMIN") || hasRole("SUPER_ADMIN");

  const sidebar = (
    <div className="space-y-6">
      {canSeeAdmin ? (
        <NavLink
          to="/admin"
          className="flex items-center gap-3 rounded-2xl border border-white/10 px-4 py-3 text-sm font-semibold text-white/80 transition hover:border-white/25 hover:bg-white/10 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Panel Admin</span>
        </NavLink>
      ) : null}

      <div className="space-y-2">
        <p className="px-3 text-[11px] font-bold uppercase tracking-[0.26em] text-white/40">Contabilidad</p>
        <div className="space-y-1">
          {menuItems.map((item) => <SidebarLink key={item.path} item={item} />)}
        </div>
      </div>
    </div>
  );

  return (
    <AppShell sidebar={sidebar}>
      <Outlet />
    </AppShell>
  );
}


