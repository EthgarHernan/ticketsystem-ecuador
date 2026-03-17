import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { DatePicker } from "../../components/ui/DatePicker";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import Table from "../../components/ui/Table";
import { get, post } from "../../lib/api";
import { formatCurrency, formatDateTime, invoiceStatusMap, orderStatusMap } from "./utils";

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

function OrderStatusBadge({ status }) {
  const config = orderStatusMap[status] || { label: status || "-", className: "bg-slate-100 text-slate-700" };
  return <Badge className={config.className}>{config.label}</Badge>;
}

function InvoiceStatusBadge({ status }) {
  if (!status) return <span className="text-sm text-textMuted">-</span>;
  const config = invoiceStatusMap[status] || { label: status, className: "bg-slate-100 text-slate-700" };
  const icon = status === "AUTHORIZED" ? "✓" : status === "REJECTED" ? "✗" : "⏳";
  return <Badge className={config.className}>{icon} {config.label}</Badge>;
}

export default function OrdersListPage() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({ from: "", to: "", status: "", method: "", search: "", page: 1 });
  const [selectedOrder, setSelectedOrder] = useState(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-orders", filters],
    queryFn: () =>
      get("/accounting/sales", {
        from: filters.from || undefined,
        to: filters.to || undefined,
        status: filters.status || undefined,
        method: filters.method || undefined,
        search: filters.search || undefined,
        page: filters.page,
      }),
  });

  const confirmTransferMutation = useMutation({
    mutationFn: (orderId) => post(`/orders/${orderId}/confirm-transfer`, {}),
    onSuccess: () => {
      toast.success("Transferencia confirmada correctamente");
      setSelectedOrder(null);
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["transfers-pending"] });
    },
    onError: (mutationError) => {
      toast.error(mutationError.message || "No se pudo confirmar la transferencia");
    },
  });

  const rows = data?.data || [];
  const totalPages = data?.totalPages || 1;

  const columns = useMemo(
    () => [
      {
        key: "orderNumber",
        label: "Numero",
        render: (row) => (
          <div>
            <p className="font-semibold text-ink">{row.orderNumber}</p>
            <p className="text-xs uppercase tracking-[0.18em] text-textMuted">{row.channel || "WEB"}</p>
          </div>
        ),
      },
      {
        key: "customer",
        label: "Cliente",
        render: (row) => (
          <div>
            <p className="font-medium text-ink">{row.party?.displayName || row.buyerName || "Cliente"}</p>
            <p className="text-sm text-textMuted">{row.party?.email || row.buyerEmail || "-"}</p>
          </div>
        ),
      },
      {
        key: "event",
        label: "Evento",
        render: (row) => {
          const eventName = row.tickets?.[0]?.ticketType?.event?.name || row.event?.name || "-";
          return <span className="text-sm text-ink">{eventName}</span>;
        },
      },
      { key: "paymentMethod", label: "Metodo", render: (row) => <span className="text-sm text-ink">{row.paymentMethod || "-"}</span> },
      { key: "total", label: "Total", render: (row) => <span className="font-semibold text-primary">{formatCurrency(row.total)}</span> },
      { key: "status", label: "Estado", render: (row) => <OrderStatusBadge status={row.status} /> },
      { key: "invoice", label: "Factura SRI", render: (row) => <InvoiceStatusBadge status={row.invoice?.status} /> },
      { key: "createdAt", label: "Fecha", render: (row) => <span className="text-sm text-textMuted">{formatDateTime(row.createdAt)}</span> },
      {
        key: "actions",
        label: "Acciones",
        render: (row) => (
          <div className="flex flex-wrap gap-2">
            <Link to={`/admin/ordenes/${row.orderNumber}`}>
              <Button variant="outline" size="sm">
                <Eye className="h-4 w-4" />
                Ver detalle
              </Button>
            </Link>
            {row.status === "AWAITING_TRANSFER" ? (
              <Button variant="primary" size="sm" onClick={() => setSelectedOrder(row)}>
                <CheckCircle2 className="h-4 w-4" />
                Confirmar transferencia
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [],
  );

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value, page: key === "page" ? value : 1 }));
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Panel Admin</p>
        <h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">Ordenes</h1>
      </div>

      {error ? <AlertBanner error={error} /> : null}

      <Card className="p-6">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <DatePicker label="Desde" value={filters.from} onChange={(event) => updateFilter("from", event.target.value)} />
          <DatePicker label="Hasta" value={filters.to} onChange={(event) => updateFilter("to", event.target.value)} />
          <Select label="Estado" value={filters.status} onChange={(event) => updateFilter("status", event.target.value)} options={statusOptions} />
          <Select label="Metodo de pago" value={filters.method} onChange={(event) => updateFilter("method", event.target.value)} options={methodOptions} />
          <Input label="Busqueda" value={filters.search} onChange={(event) => updateFilter("search", event.target.value)} placeholder="Numero de orden o email" />
        </div>
      </Card>

      <Table columns={columns} data={rows} loading={isLoading} emptyMessage="Aun no hay ordenes registradas." page={filters.page} totalPages={totalPages} onPageChange={(nextPage) => updateFilter("page", nextPage)} />

      <ConfirmDialog
        isOpen={Boolean(selectedOrder)}
        title="Confirmar transferencia"
        description="Si la orden esta pendiente por transferencia, esta accion la marcara como pagada."
        confirmLabel="Confirmar"
        confirmVariant="primary"
        loading={confirmTransferMutation.isPending}
        onConfirm={() => selectedOrder && confirmTransferMutation.mutate(selectedOrder.id)}
        onClose={() => setSelectedOrder(null)}
      />
    </div>
  );
}
