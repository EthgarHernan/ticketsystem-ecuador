import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Banknote, CheckCircle2, Clock3, Receipt, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Link } from "react-router-dom";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { StatCard } from "../../components/ui/StatCard";
import { get } from "../../lib/api";

function formatCurrency(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

function EmptyChart({ message }) {
  return (
    <div className="flex h-[280px] items-center justify-center rounded-[24px] border border-dashed border-borderSoft bg-surface text-center text-sm text-textMuted">
      {message}
    </div>
  );
}

function ProgressRow({ label, value, max }) {
  const width = max > 0 ? (value / max) * 100 : 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-4 text-sm">
        <span className="font-medium text-ink">{label}</span>
        <span className="font-semibold text-primary">{formatCurrency(value)}</span>
      </div>
      <div className="h-2 rounded-full bg-slate-100">
        <div className="h-2 rounded-full bg-primary" style={{ width: `${Math.max(width, 4)}%` }} />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: async () => {
      const [admin, accounting] = await Promise.all([
        get("/admin/dashboard"),
        get("/accounting/dashboard").catch(() => null),
      ]);

      return {
        admin,
        accounting,
      };
    },
    refetchInterval: 60000,
  });

  const adminData = data?.admin || {};
  const accounting = data?.accounting || {};
  const sales = accounting.sales || { today: 0, week: 0, month: 0, compareLastMonth: 0 };
  const invoices = accounting.invoices || { authorized: 0, pending: 0, rejected: 0, errorRate: 0 };
  const pendingTransfers = accounting.pendingTransfers ?? adminData?.totals?.pendingTransfers ?? 0;
  const openShifts = accounting.openShifts ?? adminData?.totals?.openShifts ?? 0;
  const unresolvedFraud = accounting.fraudFlags?.unresolved ?? adminData?.totals?.unresolvedFraud ?? 0;
  const byEvent = accounting.byEvent || [];
  const byCashier = accounting.byCashier || [];

  const chartData = byEvent.map((item) => ({
    name: item.eventName,
    total: Number(item.total || 0),
    orders: Number(item.orderCount || 0),
  }));

  const topEventMax = Math.max(...byEvent.map((item) => Number(item.total || 0)), 0);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Panel Admin</p>
        <h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">Dashboard General</h1>
      </div>

      {error ? <AlertBanner error={error} variant="error" /> : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Ventas hoy" value={sales.today} isCurrency loading={isLoading} icon={Banknote} />
        <StatCard title="Ventas semana" value={sales.week} isCurrency loading={isLoading} icon={Receipt} />
        <StatCard title="Ventas mes" value={sales.month} isCurrency loading={isLoading} icon={Users} />
        <StatCard title="Comparativa" value={sales.compareLastMonth} isCurrency variation={sales.compareLastMonth >= 0 ? 1 : -1} loading={isLoading} icon={CheckCircle2} />
      </div>

      {!isLoading && pendingTransfers > 0 ? (
        <AlertBanner
          variant="warning"
          title="Transferencias pendientes"
          message={`${pendingTransfers} transferencia(s) esperando validacion manual.`}
          showCode={false}
        />
      ) : null}

      {!isLoading && invoices.errorRate > 5 ? (
        <AlertBanner
          variant="error"
          title="Facturacion SRI con incidencias"
          message={`${invoices.errorRate}% de facturas presentan error o rechazo.`}
          showCode={false}
        />
      ) : null}

      {!isLoading && openShifts > 0 ? (
        <AlertBanner
          variant="info"
          title="Turnos activos"
          message={`${openShifts} cajero(s) mantienen turno abierto en este momento.`}
          showCode={false}
        />
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card className="p-6">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-textMuted">Ventas destacadas</p>
              <h2 className="mt-2 font-heading text-2xl font-extrabold uppercase text-ink">Top eventos</h2>
            </div>
            {pendingTransfers > 0 ? (
              <Link to="/admin/transferencias">
                <Button variant="outline">Revisar transferencias</Button>
              </Link>
            ) : null}
          </div>

          {isLoading ? (
            <div className="h-[280px] animate-pulse rounded-[24px] bg-slate-100" />
          ) : chartData.length ? (
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} interval={0} angle={-18} textAnchor="end" height={60} />
                  <YAxis tickFormatter={(value) => `$${value}`} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(value) => formatCurrency(value)} />
                  <Bar dataKey="total" fill="var(--color-primary)" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyChart message="Aun no hay ventas registradas" />
          )}
        </Card>

        <Card className="p-6">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-textMuted">Estado del sistema</p>
          <h2 className="mt-2 font-heading text-2xl font-extrabold uppercase text-ink">Monitoreo rapido</h2>
          <div className="mt-6 space-y-4">
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
              <span className="text-sm font-medium text-ink">Facturas autorizadas</span>
              <span className="font-bold text-emerald-600">{invoices.authorized || 0}</span>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
              <span className="text-sm font-medium text-ink">Facturas pendientes</span>
              <span className="font-bold text-amber-600">{invoices.pending || 0}</span>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
              <span className="text-sm font-medium text-ink">Facturas rechazadas</span>
              <span className="font-bold text-red-600">{invoices.rejected || 0}</span>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
              <span className="text-sm font-medium text-ink">Transferencias pendientes</span>
              <span className="font-bold text-primary">{pendingTransfers}</span>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
              <span className="text-sm font-medium text-ink">Flags de fraude</span>
              <span className="font-bold text-red-600">{unresolvedFraud}</span>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
              <span className="text-sm font-medium text-ink">Turnos activos</span>
              <span className="font-bold text-sky-600">{openShifts}</span>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="p-6">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-textMuted">Top 5 eventos</p>
          <div className="mt-5 space-y-4">
            {isLoading ? (
              Array.from({ length: 5 }).map((_, index) => <div key={index} className="h-10 animate-pulse rounded-2xl bg-slate-100" />)
            ) : byEvent.length ? (
              byEvent.map((item) => (
                <ProgressRow key={item.eventId} label={item.eventName} value={Number(item.total || 0)} max={topEventMax} />
              ))
            ) : (
              <p className="rounded-2xl border border-dashed border-borderSoft px-4 py-6 text-center text-sm text-textMuted">Aun no hay ventas registradas</p>
            )}
          </div>
        </Card>

        <Card className="p-6">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-textMuted">Ranking cajeros</p>
          <div className="mt-5 overflow-hidden rounded-[20px] border border-borderSoft">
            <div className="grid grid-cols-[1.2fr_0.6fr_0.7fr] bg-surface px-4 py-3 text-xs font-bold uppercase tracking-[0.18em] text-textMuted">
              <span>Cajero</span>
              <span>Ordenes</span>
              <span>Total</span>
            </div>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, index) => <div key={index} className="h-12 animate-pulse border-t border-borderSoft bg-white px-4" />)
            ) : byCashier.length ? (
              byCashier.map((item) => (
                <div key={item.cashierId} className="grid grid-cols-[1.2fr_0.6fr_0.7fr] items-center border-t border-borderSoft px-4 py-3 text-sm text-ink">
                  <span className="font-medium">{item.cashierName}</span>
                  <span>{item.orders}</span>
                  <span className="font-semibold text-primary">{formatCurrency(item.total)}</span>
                </div>
              ))
            ) : (
              <div className="px-4 py-6 text-center text-sm text-textMuted">Aun no hay ventas registradas</div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

