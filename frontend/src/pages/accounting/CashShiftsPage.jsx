import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, Printer } from "lucide-react";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import Table from "../../components/ui/Table";
import { get } from "../../lib/api";
import { formatCurrency, formatDateTime } from "../admin/utils";

function getDifferenceStyle(value) {
  const numeric = Number(value || 0);
  if (numeric === 0) return "text-emerald-600";
  if (numeric < 0) return "text-red-600";
  return "text-amber-600";
}

function getShiftStatusBadge(status) {
  const map = {
    OPEN: { label: "OPEN", className: "bg-sky-100 text-sky-700" },
    PENDING_REVIEW: { label: "PENDING_APPROVAL", className: "bg-amber-100 text-amber-800" },
    CLOSED: { label: "APPROVED", className: "bg-emerald-100 text-emerald-700" },
    DISPUTED: { label: "DISPUTED", className: "bg-red-100 text-red-700" },
  };
  const config = map[status] || { label: status || "-", className: "bg-slate-100 text-slate-700" };
  return <Badge className={config.className}>{config.label}</Badge>;
}

function parseNotes(value) {
  if (!value) return {};
  try {
    return JSON.parse(value);
  } catch (_error) {
    return {};
  }
}

export default function CashShiftsPage() {
  const [selectedShift, setSelectedShift] = useState(null);
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["accounting-cash-shifts"],
    queryFn: () => get("/accounting/cash-shifts"),
  });

  const columns = useMemo(() => [
    { key: "cashier", label: "Cajero", render: (row) => row.cashier?.displayName || "-" },
    { key: "register", label: "Ventanilla", render: (row) => row.register?.name || "-" },
    { key: "openedAt", label: "Apertura", render: (row) => formatDateTime(row.openedAt) },
    { key: "closedAt", label: "Cierre", render: (row) => formatDateTime(row.closedAt) },
    { key: "openingAmount", label: "Apertura ($)", render: (row) => formatCurrency(row.openingAmount) },
    { key: "actualClosingAmount", label: "Cierre ($)", render: (row) => formatCurrency(row.actualClosingAmount) },
    {
      key: "difference",
      label: "Diferencia",
      render: (row) => {
        const difference = Number(row.actualClosingAmount || 0) - Number(row.expectedClosingAmount || 0);
        return <span className={`font-semibold ${getDifferenceStyle(difference)}`}>{formatCurrency(difference)}</span>;
      },
    },
    { key: "status", label: "Estado", render: (row) => getShiftStatusBadge(row.status) },
    {
      key: "actions",
      label: "Acciones",
      render: (row) => (
        <Button variant="outline" size="sm" onClick={async () => {
          setSelectedShift(row);
          setReportLoading(true);
          try {
            const response = await get(`/cashier/shifts/${row.id}/report`);
            setReportData(response.data || response);
          } finally {
            setReportLoading(false);
          }
        }}>
          <Eye className="h-4 w-4" />Ver reporte
        </Button>
      ),
    },
  ], []);

  const parsedNotes = parseNotes(reportData?.shift?.notes || selectedShift?.notes);

  return (
    <div className="space-y-6">
      <style>{`@media print { body * { visibility: hidden !important; } .print-report, .print-report * { visibility: visible !important; } .print-report { position: absolute; inset: 0; padding: 24px; background: white; } }`}</style>
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Contabilidad</p>
        <h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">Cierres de caja</h1>
      </div>

      {error ? <AlertBanner error={error} /> : null}

      <Table columns={columns} data={data?.data || []} loading={isLoading} emptyMessage="No hay turnos de caja registrados." />

      <Modal
        isOpen={Boolean(selectedShift)}
        title={`Reporte de turno ${selectedShift?.id?.slice(0, 8) || ""}`}
        onClose={() => { setSelectedShift(null); setReportData(null); }}
        size="xl"
        footer={<div className="flex justify-end"><Button variant="primary" onClick={() => window.print()}><Printer className="h-4 w-4" />Imprimir</Button></div>}
      >
        <div className="print-report space-y-5">
          {reportLoading ? <p className="text-sm text-textMuted">Cargando reporte...</p> : null}
          {!reportLoading && selectedShift ? (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-[20px] bg-surface p-4 text-sm text-ink">
                  <p><span className="font-semibold">Cajero:</span> {selectedShift.cashier?.displayName || "-"}</p>
                  <p><span className="font-semibold">Ventanilla:</span> {selectedShift.register?.name || "-"}</p>
                  <p><span className="font-semibold">Apertura:</span> {formatDateTime(selectedShift.openedAt)}</p>
                  <p><span className="font-semibold">Cierre:</span> {formatDateTime(selectedShift.closedAt)}</p>
                </div>
                <div className="rounded-[20px] bg-surface p-4 text-sm text-ink">
                  <p><span className="font-semibold">Monto apertura:</span> {formatCurrency(selectedShift.openingAmount)}</p>
                  <p><span className="font-semibold">Esperado:</span> {formatCurrency(selectedShift.expectedClosingAmount)}</p>
                  <p><span className="font-semibold">Declarado:</span> {formatCurrency(selectedShift.actualClosingAmount)}</p>
                  <p><span className="font-semibold">Diferencia:</span> <span className={getDifferenceStyle(Number(selectedShift.actualClosingAmount || 0) - Number(selectedShift.expectedClosingAmount || 0))}>{formatCurrency(Number(selectedShift.actualClosingAmount || 0) - Number(selectedShift.expectedClosingAmount || 0))}</span></p>
                </div>
              </div>

              <div className="rounded-[20px] border border-borderSoft p-4 text-sm text-ink">
                <p className="font-semibold">Breakdown por metodo</p>
                <pre className="mt-3 whitespace-pre-wrap text-xs text-textMuted">{JSON.stringify(reportData?.summary?.totalsByMethod || {}, null, 2)}</pre>
              </div>

              <div className="rounded-[20px] border border-borderSoft p-4 text-sm text-ink">
                <p className="font-semibold">Notas del turno</p>
                <pre className="mt-3 whitespace-pre-wrap text-xs text-textMuted">{JSON.stringify(parsedNotes, null, 2)}</pre>
              </div>
            </>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
