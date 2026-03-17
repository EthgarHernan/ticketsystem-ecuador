import { LogOut, Menu, X } from "lucide-react";
import { useMemo, useState } from "react";

import { useAuth } from "../../hooks/useAuth";
import { useTheme } from "../../hooks/useTheme";

export default function AppShell({ sidebar, headerActions = null, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { party, logout } = useAuth();
  const theme = useTheme();

  const companyName = useMemo(() => theme.companyName || document.title || "TicketSystem", [theme.companyName]);

  return (
    <div className="min-h-screen bg-surface text-ink">
      <div className="fixed left-0 top-0 z-40 hidden h-screen w-60 border-r border-borderSoft bg-bgDark text-textLight lg:block">
        <div className="flex h-[60px] items-center gap-3 border-b border-white/10 px-5">
          {theme.logoUrl ? (
            <img src={theme.logoUrl} alt={companyName} className="h-9 w-9 rounded-xl object-cover" />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-sm font-bold text-white">
              {companyName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate font-heading text-sm font-bold uppercase tracking-[0.18em] text-white">
              {companyName}
            </p>
            <p className="truncate text-xs text-white/60">Panel administrativo</p>
          </div>
        </div>
        <div className="h-[calc(100vh-60px)] overflow-y-auto px-4 py-5">{sidebar}</div>
      </div>

      {sidebarOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Cerrar menu"
            className="absolute inset-0 bg-black/50"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative h-full w-60 border-r border-white/10 bg-bgDark p-4 text-textLight shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-4">
              <p className="font-heading text-sm font-bold uppercase tracking-[0.18em] text-white">{companyName}</p>
              <button
                type="button"
                className="rounded-full border border-white/15 p-2 text-white/80"
                onClick={() => setSidebarOpen(false)}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto">{sidebar}</div>
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-60">
        <header className="sticky top-0 z-30 flex h-[60px] items-center justify-between border-b border-borderSoft bg-white/90 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-borderSoft bg-white text-ink lg:hidden"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-textMuted">Sesion activa</p>
              <p className="font-semibold text-ink">{party?.displayName || "Usuario"}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {headerActions}
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-2 rounded-full border border-borderSoft px-4 py-2 text-sm font-semibold text-ink transition hover:border-primary hover:text-primary"
            >
              <LogOut className="h-4 w-4" />
              Salir
            </button>
          </div>
        </header>

        <main className="min-h-[calc(100vh-60px)] px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
