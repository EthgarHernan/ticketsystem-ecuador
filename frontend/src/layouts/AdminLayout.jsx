import {
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  LayoutDashboard,
  MapPin,
  Settings,
  Shield,
  ShoppingCart,
  Tag,
  UserCircle,
  Users,
} from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import AppShell from "../components/shared/AppShell";
import { Badge } from "../components/ui/Badge";
import { get } from "../lib/api";
import { useAuth } from "../hooks/useAuth";

const menuItems = [
  { label: "Dashboard", icon: LayoutDashboard, path: "/admin", permission: null },
  { label: "Eventos", icon: Calendar, path: "/admin/eventos", permission: "events.view" },
  { label: "Ordenes", icon: ShoppingCart, path: "/admin/ordenes", permission: "orders.view" },
  { label: "Transferencias", icon: ArrowLeftRight, path: "/admin/transferencias", permission: "transfers.view", badgeQuery: true },
  { label: "Usuarios", icon: Users, path: "/admin/usuarios", permission: "users.view" },
  { label: "Clientes", icon: UserCircle, path: "/admin/clientes", permission: "users.view" },
  { label: "Taxonomias", icon: Tag, path: "/admin/taxonomias", permission: "settings.edit" },
  { label: "Venues", icon: MapPin, path: "/admin/venues", permission: "settings.edit" },
  { label: "Auditoria", icon: Shield, path: "/admin/auditoria", permission: "audit.view" },
  { label: "Configuracion", icon: Settings, path: "/admin/configuracion", permission: "settings.view" },
  { label: "Catalogo Errores", icon: AlertTriangle, path: "/admin/errores", permission: "settings.edit" },
];

function MenuLink({ item, pendingTransfers }) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.path}
      end={item.path === "/admin"}
      className={({ isActive }) =>
        [
          "flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition",
          isActive ? "bg-white text-ink shadow-soft" : "text-white/72 hover:bg-white/10 hover:text-white",
        ].join(" ")
      }
    >
      <span className="flex items-center gap-3">
        <Icon className="h-4 w-4" />
        <span>{item.label}</span>
      </span>
      {item.badgeQuery && pendingTransfers > 0 ? (
        <Badge variant="danger" className="!px-2 !py-0.5 !text-[10px]">{pendingTransfers}</Badge>
      ) : null}
    </NavLink>
  );
}

export default function AdminLayout() {
  const { hasPermission } = useAuth();
  const visibleItems = menuItems.filter((item) => !item.permission || hasPermission(item.permission));

  const { data: pendingData } = useQuery({
    queryKey: ["admin-transfer-badge"],
    queryFn: () => get("/transfers/pending", { page: 1, limit: 1 }),
    enabled: visibleItems.some((item) => item.badgeQuery),
    refetchInterval: 60000,
  });

  const pendingTransfers = pendingData?.total || 0;
  const primaryItems = visibleItems.slice(0, 6);
  const secondaryItems = visibleItems.slice(6);

  const sidebar = (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="px-3 text-[11px] font-bold uppercase tracking-[0.26em] text-white/40">Operacion</p>
        <div className="space-y-1">
          {primaryItems.map((item) => <MenuLink key={item.path} item={item} pendingTransfers={pendingTransfers} />)}
        </div>
      </div>
      {secondaryItems.length ? (
        <div className="space-y-2 border-t border-white/10 pt-6">
          <p className="px-3 text-[11px] font-bold uppercase tracking-[0.26em] text-white/40">Control</p>
          <div className="space-y-1">
            {secondaryItems.map((item) => <MenuLink key={item.path} item={item} pendingTransfers={pendingTransfers} />)}
          </div>
        </div>
      ) : null}
    </div>
  );

  return (
    <AppShell sidebar={sidebar}>
      <Outlet />
    </AppShell>
  );
}
