import { LogOut, Store } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";

import { Button } from "../components/ui/Button";
import { useAuth } from "../hooks/useAuth";
import { useTheme } from "../hooks/useTheme";

function shiftBadge(hasOpenShift) {
  return hasOpenShift
    ? "bg-emerald-100 text-emerald-700 border-emerald-200"
    : "bg-red-100 text-red-700 border-red-200";
}

export default function CashierLayout({ currentShift = null }) {
  const { party, logout } = useAuth();
  const theme = useTheme();
  const assignedRegister = party?.employment?.assignedRegisters?.[0] || currentShift?.register?.name || "Sin ventanilla";
  const hasOpenShift = Boolean(currentShift);

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-30 border-b border-borderSoft bg-white">
        <div className="page-shell flex min-h-[72px] flex-wrap items-center justify-between gap-4 py-3">
          <div className="flex items-center gap-3">
            {theme.logoUrl ? (
              <img src={theme.logoUrl} alt={theme.companyName} className="h-10 w-auto object-contain" />
            ) : (
              <div className="grid h-11 w-11 place-items-center rounded-full bg-primary text-sm font-black text-white">TS</div>
            )}
            <div>
              <p className="font-heading text-xl font-extrabold uppercase tracking-[0.12em] text-ink">{theme.companyName || "TicketSystem"}</p>
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Caja / Ventanilla</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 md:gap-4">
            <div className="rounded-full border border-borderSoft bg-surface px-4 py-2 text-sm font-semibold text-ink">
              {party?.displayName || "Cajero"}
            </div>
            <div className="rounded-full border border-borderSoft bg-surface px-4 py-2 text-sm font-semibold text-ink">
              <Store className="mr-2 inline h-4 w-4 text-primary" />
              {assignedRegister}
            </div>
            <div className={`rounded-full border px-4 py-2 text-sm font-black uppercase tracking-[0.12em] ${shiftBadge(hasOpenShift)}`}>
              {hasOpenShift ? "Turno abierto" : "Sin turno"}
            </div>
            <Button variant="outline" onClick={logout}>
              <LogOut className="h-4 w-4" />
              Cerrar sesion
            </Button>
          </div>
        </div>
      </header>

      <main className="page-shell py-8">
        <Outlet context={{ currentShift }} />
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-20 border-t border-borderSoft bg-white md:hidden">
        <div className="grid grid-cols-3 text-center text-xs font-bold uppercase tracking-[0.12em] text-slate-600">
          <NavLink to="/cashier" end className={({ isActive }) => `px-3 py-4 ${isActive ? "text-primary" : ""}`}>Inicio</NavLink>
          <NavLink to="/cashier/venta" className={({ isActive }) => `px-3 py-4 ${isActive ? "text-primary" : ""}`}>Venta</NavLink>
          <NavLink to="/cashier/turno" className={({ isActive }) => `px-3 py-4 ${isActive ? "text-primary" : ""}`}>Turno</NavLink>
        </div>
      </nav>
    </div>
  );
}
