import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { DatePicker } from "../../components/ui/DatePicker";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import Table from "../../components/ui/Table";
import { get } from "../../lib/api";
import { formatCurrency, formatDateTime, invoiceStatusMap, orderStatusMap } from "../admin/utils";

const statusOptions = [
  { value: "", label: "Todos los estados" },
  { value: "PAID", label: "PAID" },
  { value: "PENDING", label: "PENDING" },
  { value: "AWAITING_TRANSFER", label: "AWAITING_TRANSFER" },
  { value: "CANCELLED", label: "CANCELLED" },
  { value: "REFUNDED", label: "REFUNDED" },
];

const methodOptions = [
  { value: "", label: "Todos los metodos" },
  { value: "PAYPHONE_CARD", label: "Payphone tarjeta" },
  { value: "PAYPHONE_WALLET", label: "Payphone wallet" },
  { value: "DATAFAST_WEB", label: "Datafast web" },
  { value: "DATAFAST_POS", label: "Datafast POS" },
  { value: "DEUNA_QR", label: "Deuna QR" },
  { value: "TRANSFER", label: "Transferencia" },
  { value: "CASH", label: "Efectivo" },
];

function exportCsv(rows) {
  const headers = ["Orden", "Cliente", "Evento", "Metodo", "Subtotal", "Fees", "IVA", "Total", "Estado", "Factura", "Fecha"];
  const csv = [
    headers,
    ...rows.map((r) => [
      r.orderNumber,
      r.buyerName || r.party?.displayName || "",
      r.tickets?.[0]?.ticketType?.event?.name || "-",
      r.paymentMethod,
      r.subtotal,
      r.feesTotal,
      r.taxTotal,
      r.total,
      r.status,
      r.invoice?.status || "Sin factura",
      new Date(r.createdAt).toLocaleDateString("es-EC"),
    ]),
  ].map((row) => row.join(",")).join("\n");

  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `ventas-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function SalesReportPage() {
  const [filters, setFilters] = useState({ from: "", to: "", status: "", method: "", search: "", page: 1, limit: 100 });

  const { data, isLoading, error } = useQuery({
    queryKey: ["accounting-sales-report", filters],
    queryFn: () => get("/accounting/sales", {
      from: filters.from || undefined,
      to: filters.to || undefined,
      status: filters.status || undefined,
      method: filters.method || undefined,
      search: filters.search || undefined,
      page: filters.page,
      limit: filters.limit,
    }),
  });

  const rows = data?.data || [];
  const summary = rows.reduce((acc, row) => {
    acc.total += Number(row.total || 0);
    acc.fees += Number(row.feesTotal || 0);
    acc.tax += Number(row.taxTotal || 0);
    return acc;
  }, { total: 0, fees: 0, tax: 0 });

  const columns = [
    { key: "orderNumber", label: "Orden", render: (row) => <span className="font-semibold text-ink">{row.orderNumber}</span> },
    { key: "customer", label: "Cliente", render: (row) => <div><p className="font-medium text-ink">{row.buyerName || row.party?.displayName || "-"}</p><p className="text-sm text-textMuted">{row.buyerEmail || row.party?.email || "-"}</p></div> },
    { key: "event", label: "Evento", render: (row) => row.tickets?.[0]?.ticketType?.event?.name || "-" },
    { key: "paymentMethod", label: "Metodo", render: (row) => row.paymentMethod || "-" },
    { key: "subtotal", label: "Subtotal", render: (row) => formatCurrency(row.subtotal) },
    { key: "feesTotal", label: "Comision", render: (row) => Number(row.feesTotal || 0) > 0 ? formatCurrency(row.feesTotal) : "-" },
    { key: "taxTotal", label: "IVA", render: (row) => formatCurrency(row.taxTotal) },
    { key: "total", label: "Total", render: (row) => <span className="font-semibold text-primary">{formatCurrency(row.total)}</span> },
    { key: "status", label: "Estado", render: (row) => { const cfg = orderStatusMap[row.status] || { label: row.status, className: "bg-slate-100 text-slate-700" }; return <Badge className={cfg.className}>{cfg.label}</Badge>; } },
    { key: "invoice", label: "Factura", render: (row) => { const st = row.invoice?.status; if (!st) return "-"; const cfg = invoiceStatusMap[st] || { label: st, className: "bg-slate-100 text-slate-700" }; return <Badge className={cfg.className}>{cfg.label}</Badge>; } },
    { key: "createdAt", label: "Fecha", render: (row) => formatDateTime(row.createdAt) },
  ];

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value, page: key === "page" ? value : 1 }));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Contabilidad</p>
          <h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">Reporte de ventas</h1>
        </div>
        <Button variant="outline" onClick={() => exportCsv(rows)} disabled={!rows.length}><Download className="h-4 w-4" />Exportar CSV</Button>
      </div>

      {error ? <AlertBanner error={error} /> : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5"><p className="text-xs font-bold uppercase tracking-[0.18em] text-textMuted">Total registros</p><p className="mt-3 text-3xl font-extrabold text-ink">{rows.length}</p></Card>
        <Card className="p-5"><p className="text-xs font-bold uppercase tracking-[0.18em] text-textMuted">Suma total</p><p className="mt-3 text-3xl font-extrabold text-primary">{formatCurrency(summary.total)}</p></Card>
        <Card className="p-5"><p className="text-xs font-bold uppercase tracking-[0.18em] text-textMuted">Suma fees</p><p className="mt-3 text-3xl font-extrabold text-ink">{formatCurrency(summary.fees)}</p></Card>
        <Card className="p-5"><p className="text-xs font-bold uppercase tracking-[0.18em] text-textMuted">Suma IVA</p><p className="mt-3 text-3xl font-extrabold text-ink">{formatCurrency(summary.tax)}</p></Card>
      </div>

      <Card className="p-6">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <DatePicker label="Desde" value={filters.from} onChange={(e) => updateFilter("from", e.target.value)} />
          <DatePicker label="Hasta" value={filters.to} onChange={(e) => updateFilter("to", e.target.value)} />
          <Select label="Estado" value={filters.status} onChange={(e) => updateFilter("status", e.target.value)} options={statusOptions} />
          <Select label="Metodo de pago" value={filters.method} onChange={(e) => updateFilter("method", e.target.value)} options={methodOptions} />
          <Input label="Busqueda" value={filters.search} onChange={(e) => updateFilter("search", e.target.value)} placeholder="Orden o email" />
        </div>
      </Card>

      <Table columns={columns} data={rows} loading={isLoading} emptyMessage="Aun no hay ventas registradas." page={filters.page} totalPages={data?.totalPages || 1} onPageChange={(page) => updateFilter("page", page)} />
    </div>
  );
}
