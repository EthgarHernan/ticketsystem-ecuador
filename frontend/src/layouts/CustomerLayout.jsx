import { Home, LogOut, Receipt, Settings2, Ticket, UserRound } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";
import { useTheme } from "../hooks/useTheme";

const links = [
  { label: "Mi Perfil", path: "/mi-cuenta", icon: UserRound },
  { label: "Mis Ordenes", path: "/mi-cuenta/ordenes", icon: Home },
  { label: "Mis Tickets", path: "/mi-cuenta/tickets", icon: Ticket },
  { label: "Mis Facturas", path: "/mi-cuenta/facturas", icon: Receipt },
  { label: "Preferencias", path: "/mi-cuenta/preferencias", icon: Settings2 },
];

function navClass(isActive) {
  return [
    "inline-flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition",
    isActive ? "bg-primary text-white shadow-soft" : "text-ink hover:bg-slate-100",
  ].join(" ");
}

export default function CustomerLayout() {
  const theme = useTheme();
  const { party, logout } = useAuth();
  const firstName = party?.person?.firstName || party?.displayName?.split(" ")?.[0] || "Cliente";

  return (
    <div className="min-h-screen bg-surface text-ink">
      <header className="sticky top-0 z-30 border-b border-borderSoft bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 lg:px-8">
          <div className="flex items-center gap-3">
            {theme.logoUrl ? (
              <img src={theme.logoUrl} alt={theme.companyName} className="h-10 w-auto object-contain" />
            ) : (
              <div className="grid h-10 w-10 place-items-center rounded-2xl bg-primary text-sm font-black text-white">
                {(theme.companyName || "TS").slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <p className="font-heading text-sm font-black uppercase tracking-[0.18em] text-ink">{theme.companyName || "TicketSystem"}</p>
              <p className="text-xs text-textMuted">Hola, {firstName}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-2 rounded-full border border-borderSoft px-4 py-2 text-sm font-semibold text-ink transition hover:border-primary hover:text-primary"
          >
            <LogOut className="h-4 w-4" />
            Cerrar sesion
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 lg:px-8">
        <div className="mb-6 flex gap-2 overflow-x-auto pb-2 lg:hidden">
          {links.map((link) => {
            const Icon = link.icon;
            return (
              <NavLink key={link.path} to={link.path} end={link.path === "/mi-cuenta"} className={({ isActive }) => navClass(isActive)}>
                <Icon className="h-4 w-4" />
                <span className="whitespace-nowrap">{link.label}</span>
              </NavLink>
            );
          })}
        </div>

        <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="hidden rounded-[28px] border border-borderSoft bg-white p-4 shadow-soft lg:block">
            <nav className="space-y-2">
              {links.map((link) => {
                const Icon = link.icon;
                return (
                  <NavLink key={link.path} to={link.path} end={link.path === "/mi-cuenta"} className={({ isActive }) => navClass(isActive)}>
                    <Icon className="h-4 w-4" />
                    {link.label}
                  </NavLink>
                );
              })}
            </nav>
          </aside>

          <section className="min-w-0">
            <Outlet />
          </section>
        </div>
      </div>
    </div>
  );
}
