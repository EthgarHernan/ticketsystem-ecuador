import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CreditCard, Receipt, ShieldAlert, Wallet } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { AlertBanner } from "../../components/ui/AlertBanner";
import Card from "../../components/ui/Card";
import { StatCard } from "../../components/ui/StatCard";
import { get } from "../../lib/api";
import { formatCurrency } from "../admin/utils";

function truncateLabel(value) {
  if (!value) return "-";
  return value.length > 20 ? `${value.slice(0, 20)}...` : value;
}

export default function AccountingDashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["accounting-dashboard"],
    queryFn: () => get("/accounting/dashboard"),
    refetchInterval: 60000,
  });

  const sales = data?.sales || { today: 0, week: 0, month: 0 };
  const invoices = data?.invoices || { authorized: 0, pending: 0, rejected: 0, errorRate: 0 };
  const errorRate = Number(invoices.errorRate || 0);
  const errorVariant = errorRate > 5 ? "text-red-600" : errorRate > 1 ? "text-amber-600" : "text-emerald-600";
  const chartData = (data?.byEvent || []).map((item) => ({
    name: truncateLabel(item.eventName),
    total: Number(item.total || 0),
  }));

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Contabilidad</p>
        <h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">Dashboard contable</h1>
      </div>

      {error ? <AlertBanner error={error} /> : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Ventas hoy" value={sales.today} isCurrency loading={isLoading} icon={Wallet} />
        <StatCard title="Ventas semana" value={sales.week} isCurrency loading={isLoading} icon={CreditCard} />
        <StatCard title="Ventas mes" value={sales.month} isCurrency loading={isLoading} icon={Receipt} />
        <StatCard title="Transferencias pendientes" value={data?.pendingTransfers || 0} loading={isLoading} icon={AlertTriangle} />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard title="Facturas autorizadas" value={invoices.authorized} loading={isLoading} icon={Receipt} />
        <StatCard title="Facturas pendientes" value={invoices.pending} loading={isLoading} icon={AlertTriangle} />
        <StatCard title="Tasa de error SRI" value={errorRate} suffix="%" loading={isLoading} icon={ShieldAlert} valueClassName={errorVariant} />
      </div>

      <Card className="p-6">
        <div className="mb-5">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-textMuted">Ventas por evento</p>
          <h2 className="mt-2 font-heading text-2xl font-extrabold uppercase text-ink">Top 5 eventos</h2>
        </div>

        {isLoading ? (
          <div className="h-[320px] animate-pulse rounded-[24px] bg-slate-100" />
        ) : chartData.length ? (
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(value) => `$${value}`} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="total" fill="var(--color-primary)" radius={[10, 10, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-[320px] items-center justify-center rounded-[24px] border border-dashed border-borderSoft bg-surface text-center text-sm text-textMuted">
            Aun no hay ventas registradas
          </div>
        )}
      </Card>
    </div>
  );
}
