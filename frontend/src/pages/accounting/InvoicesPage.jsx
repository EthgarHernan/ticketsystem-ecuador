import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, RefreshCcw } from "lucide-react";
import toast from "react-hot-toast";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { DatePicker } from "../../components/ui/DatePicker";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { get, post } from "../../lib/api";
import { formatCurrency, formatDateTime, invoiceStatusMap } from "../admin/utils";

const statusOptions = [
  { value: "", label: "Todos los estados" },
  { value: "AUTHORIZED", label: "AUTHORIZED" },
  { value: "PENDING", label: "PENDING" },
  { value: "PROCESSING", label: "PROCESSING" },
  { value: "REJECTED", label: "REJECTED" },
];

export default function InvoicesPage() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({ status: "", from: "", to: "", search: "", page: 1 });

  const { data, isLoading, error } = useQuery({
    queryKey: ["accounting-invoices", filters],
    queryFn: () => get("/accounting/invoices", {
      status: filters.status || undefined,
      from: filters.from || undefined,
      to: filters.to || undefined,
      search: filters.search || undefined,
      page: filters.page,
      limit: 100,
    }),
    refetchInterval: 30000,
  });

  const retryMutation = useMutation({
    mutationFn: (id) => post(`/accounting/invoices/${id}/retry`, {}),
    onSuccess: () => {
      toast.success("Reintento de factura encolado");
      queryClient.invalidateQueries({ queryKey: ["accounting-invoices"] });
      queryClient.invalidateQueries({ queryKey: ["accounting-dashboard"] });
    },
    onError: (mutationError) => toast.error(mutationError.message || "No se pudo reintentar la factura"),
  });

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value, page: key === "page" ? value : 1 }));
  }

  const rows = data?.data || [];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Contabilidad</p>
        <h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">Facturas SRI</h1>
      </div>

      {error ? <AlertBanner error={error} /> : null}

      <Card className="p-6">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Select label="Estado" value={filters.status} onChange={(e) => updateFilter("status", e.target.value)} options={statusOptions} />
          <DatePicker label="Desde" value={filters.from} onChange={(e) => updateFilter("from", e.target.value)} />
          <DatePicker label="Hasta" value={filters.to} onChange={(e) => updateFilter("to", e.target.value)} />
          <Input label="Busqueda" value={filters.search} onChange={(e) => updateFilter("search", e.target.value)} placeholder="Cliente, orden o clave" />
        </div>
      </Card>

      <div className="overflow-hidden rounded-[24px] border border-borderSoft bg-white shadow-soft">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-borderSoft text-left">
            <thead className="bg-surface">
              <tr>
                {['Numero','Orden','Cliente','Monto','Estado','Auth code','Fecha emision','Acciones'].map((header) => (
                  <th key={header} className="px-4 py-3 text-xs font-bold uppercase tracking-[0.18em] text-textMuted">{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? Array.from({ length: 5 }).map((_, index) => <tr key={index}><td colSpan={8} className="px-4 py-4"><div className="h-4 animate-pulse rounded-full bg-slate-200" /></td></tr>) : null}
              {!isLoading && rows.length === 0 ? <tr><td colSpan={8} className="px-4 py-10 text-center text-sm text-textMuted">No hay facturas para los filtros aplicados.</td></tr> : null}
              {!isLoading ? rows.map((row) => {
                const cfg = invoiceStatusMap[row.status] || { label: row.status, className: "bg-slate-100 text-slate-700" };
                return (
                  <tr key={row.id} className={`border-b border-borderSoft last:border-b-0 ${row.status === "REJECTED" ? "bg-red-50" : "hover:bg-slate-50"}`}>
                    <td className="px-4 py-4 text-sm text-ink">{row.accessKey?.slice(-10) || row.id.slice(0, 8)}</td>
                    <td className="px-4 py-4 text-sm text-ink">{row.order?.orderNumber || "-"}</td>
                    <td className="px-4 py-4 text-sm text-ink">{row.buyerName || row.party?.displayName || "-"}</td>
                    <td className="px-4 py-4 text-sm text-ink">{formatCurrency(row.total)}</td>
                    <td className="px-4 py-4"><Badge className={cfg.className}>{cfg.label}</Badge></td>
                    <td className="px-4 py-4 text-sm text-textMuted">{row.authorizationNumber || row.authCode || "-"}</td>
                    <td className="px-4 py-4 text-sm text-textMuted">{formatDateTime(row.createdAt)}</td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap gap-2">
                        <Button variant="outline" size="sm" disabled={!row.xmlUrl} title={row.xmlUrl ? "Abrir XML" : "XML no disponible"} onClick={() => row.xmlUrl && window.open(`/api/v1/accounting/invoices/${row.id}/xml`, "_blank")}>
                          <ExternalLink className="h-4 w-4" />XML
                        </Button>
                        <Button variant="outline" size="sm" disabled={!row.pdfUrl} title={row.pdfUrl ? "Abrir RIDE" : "RIDE no disponible"} onClick={() => row.pdfUrl && window.open(`/api/v1/accounting/invoices/${row.id}/ride`, "_blank")}>
                          <ExternalLink className="h-4 w-4" />RIDE
                        </Button>
                        <Button variant="outline" size="sm" disabled={row.status !== "REJECTED"} title={row.status === "REJECTED" ? "Reintentar" : "TODO: solo se permite reintentar facturas rechazadas"} onClick={() => retryMutation.mutate(row.id)}>
                          <RefreshCcw className="h-4 w-4" />Reintentar
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              }) : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
