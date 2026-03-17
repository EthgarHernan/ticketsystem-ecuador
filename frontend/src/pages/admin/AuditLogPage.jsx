import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy } from "lucide-react";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { DatePicker } from "../../components/ui/DatePicker";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { get } from "../../lib/api";
import { auditActionLabels, formatDateTime, getAuditActionLabel } from "./utils";

const actionOptions = [{ value: "", label: "Todas las acciones" }, ...Object.entries(auditActionLabels).map(([value, label]) => ({ value, label }))];
const outcomeOptions = [{ value: "", label: "Todos los resultados" }, { value: "SUCCESS", label: "SUCCESS" }, { value: "FAILURE", label: "FAILURE" }, { value: "PARTIAL", label: "PARTIAL" }];

function OutcomeBadge({ outcome }) {
  const className = outcome === "SUCCESS" ? "bg-emerald-100 text-emerald-700" : outcome === "FAILURE" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800";
  return <Badge className={className}>{outcome}</Badge>;
}

function prettyJson(value) {
  if (!value) return "-";
  try {
    return JSON.stringify(value, null, 2);
  } catch (_error) {
    return String(value);
  }
}

export default function AuditLogPage() {
  const [filters, setFilters] = useState({ partyEmail: "", action: "", outcome: "", dateFrom: "", dateTo: "", errorCode: "" });
  const [selectedLog, setSelectedLog] = useState(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-audit-log", filters],
    queryFn: () => get("/admin/audit-log", { ...filters, limit: 200 }),
    refetchInterval: 30000,
  });

  const rows = data?.data || [];

  function setFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  async function copyRequestId(requestId) {
    if (!requestId) return;
    await navigator.clipboard.writeText(requestId);
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Panel Admin</p>
        <h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">Auditoria</h1>
      </div>

      {error ? <AlertBanner error={error} /> : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        <Input label="Usuario / email" value={filters.partyEmail} onChange={(e) => setFilter("partyEmail", e.target.value)} />
        <Select label="Accion" value={filters.action} onChange={(e) => setFilter("action", e.target.value)} options={actionOptions} />
        <Select label="Resultado" value={filters.outcome} onChange={(e) => setFilter("outcome", e.target.value)} options={outcomeOptions} />
        <DatePicker label="Desde" value={filters.dateFrom} onChange={(e) => setFilter("dateFrom", e.target.value)} />
        <DatePicker label="Hasta" value={filters.dateTo} onChange={(e) => setFilter("dateTo", e.target.value)} />
        <Input label="Codigo error" value={filters.errorCode} onChange={(e) => setFilter("errorCode", e.target.value)} />
      </div>

      <div className="overflow-hidden rounded-[24px] border border-borderSoft bg-white shadow-soft">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-borderSoft text-left">
            <thead className="bg-surface">
              <tr>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-[0.18em] text-textMuted">Fecha</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-[0.18em] text-textMuted">Usuario</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-[0.18em] text-textMuted">IP</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-[0.18em] text-textMuted">Accion</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-[0.18em] text-textMuted">Entidad</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-[0.18em] text-textMuted">Resultado</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-[0.18em] text-textMuted">Error</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? Array.from({ length: 5 }).map((_, index) => (
                <tr key={index}>
                  <td colSpan={7} className="px-4 py-4"><div className="h-4 animate-pulse rounded-full bg-slate-200" /></td>
                </tr>
              )) : null}
              {!isLoading && rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-textMuted">No hay registros de auditoria para los filtros aplicados.</td>
                </tr>
              ) : null}
              {!isLoading ? rows.map((row) => (
                <tr key={row.id} className="cursor-pointer border-b border-borderSoft last:border-b-0 hover:bg-slate-50" onClick={() => setSelectedLog(row)}>
                  <td className="px-4 py-4 text-sm text-textMuted">{formatDateTime(row.createdAt)}</td>
                  <td className="px-4 py-4 text-sm text-ink">{row.partyEmail || row.partyId || "Sistema"}</td>
                  <td className="px-4 py-4 text-sm text-textMuted">{row.ipAddress || "-"}</td>
                  <td className="px-4 py-4 text-sm text-ink">{getAuditActionLabel(row.action)}</td>
                  <td className="px-4 py-4 text-sm text-ink">{row.entityType}{row.entityId ? ` · ${row.entityId.slice(0, 8)}` : ""}</td>
                  <td className="px-4 py-4"><OutcomeBadge outcome={row.outcome} /></td>
                  <td className="px-4 py-4">{row.errorCode ? <span className="text-xs font-bold uppercase tracking-[0.18em] text-red-600">{row.errorCode}</span> : <span className="text-sm text-textMuted">-</span>}</td>
                </tr>
              )) : null}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={Boolean(selectedLog)} title={selectedLog ? getAuditActionLabel(selectedLog.action) : "Detalle de auditoria"} onClose={() => setSelectedLog(null)} size="xl">
        {selectedLog ? (
          <div className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-[20px] bg-surface p-4 text-sm text-ink">
                <p><span className="font-semibold">Fecha:</span> {formatDateTime(selectedLog.createdAt)}</p>
                <p><span className="font-semibold">Usuario:</span> {selectedLog.partyEmail || selectedLog.partyId || "Sistema"}</p>
                <p><span className="font-semibold">IP:</span> {selectedLog.ipAddress || "-"}</p>
                <p><span className="font-semibold">Entidad:</span> {selectedLog.entityType} {selectedLog.entityId || ""}</p>
              </div>
              <div className="rounded-[20px] bg-surface p-4 text-sm text-ink">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p><span className="font-semibold">RequestId:</span> {selectedLog.requestId || "-"}</p>
                    {selectedLog.errorCode ? <p><span className="font-semibold">Error:</span> {selectedLog.errorCode}</p> : null}
                  </div>
                  {selectedLog.requestId ? <Button variant="outline" size="sm" onClick={() => copyRequestId(selectedLog.requestId)}><Copy className="h-4 w-4" />Copiar</Button> : null}
                </div>
              </div>
            </div>
            <div className="grid gap-4 xl:grid-cols-3">
              <div className="rounded-[20px] border border-borderSoft p-4">
                <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-textMuted">dataBefore</p>
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap text-xs text-ink">{prettyJson(selectedLog.dataBefore)}</pre>
              </div>
              <div className="rounded-[20px] border border-borderSoft p-4">
                <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-textMuted">dataAfter</p>
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap text-xs text-ink">{prettyJson(selectedLog.dataAfter)}</pre>
              </div>
              <div className="rounded-[20px] border border-borderSoft p-4">
                <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-textMuted">metadata</p>
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap text-xs text-ink">{prettyJson(selectedLog.metadata)}</pre>
              </div>
            </div>
            {selectedLog.errorCode ? <AlertBanner variant="warning" title={`Codigo ${selectedLog.errorCode}`} message={selectedLog.errorDetail || "Este registro contiene un error asociado."} showCode={false} /> : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
