import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clock3, Download, FileText } from "lucide-react";
import { useParams } from "react-router-dom";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { Modal } from "../../components/ui/Modal";
import Spinner from "../../components/ui/Spinner";
import Table from "../../components/ui/Table";
import { get } from "../../lib/api";
import { formatCurrency, formatDateTime, getAuditActionLabel, invoiceStatusMap, orderStatusMap } from "./utils";

function OutcomeDot({ outcome }) {
  const color = outcome === "SUCCESS" ? "bg-emerald-500" : outcome === "FAILURE" ? "bg-red-500" : "bg-amber-500";
  return <span className={`mt-1.5 h-3 w-3 rounded-full ${color}`} />;
}

export default function OrderDetailPage() {
  const { id } = useParams();
  const [selectedQr, setSelectedQr] = useState(null);

  const orderQuery = useQuery({
    queryKey: ["admin-order-detail", id],
    queryFn: () => get(`/orders/${id}`),
  });

  const order = orderQuery.data?.data || null;

  const auditQuery = useQuery({
    queryKey: ["admin-order-audit", order?.id],
    queryFn: () => get("/admin/audit-log", { entityType: "Order", entityId: order.id, limit: 100 }),
    enabled: Boolean(order?.id),
  });

  const auditItems = auditQuery.data?.data || order?.auditLog || [];

  const ticketColumns = useMemo(
    () => [
      { key: "ticketType", label: "Tipo", render: (row) => row.ticketType?.name || row.ticketTypeName || "-" },
      { key: "holderName", label: "Titular", render: (row) => row.holderName || order?.buyerName || "-" },
      {
        key: "qr",
        label: "QR",
        render: (row) =>
          row.qrImageBase64 ? (
            <button type="button" onClick={() => setSelectedQr({ image: row.qrImageBase64, title: row.ticketType?.name || "QR" })}>
              <img src={row.qrImageBase64} alt="QR" className="h-16 w-16 rounded-xl border border-borderSoft object-cover" />
            </button>
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-dashed border-borderSoft bg-surface text-xs text-textMuted">Sin QR</div>
          ),
      },
      {
        key: "status",
        label: "Estado",
        render: (row) => <Badge variant={row.status === "USED" ? "warning" : row.status === "CANCELLED" ? "neutral" : "success"}>{row.status || "-"}</Badge>,
      },
    ],
    [order?.buyerName],
  );

  if (orderQuery.isLoading) {
    return <div className="flex min-h-[50vh] items-center justify-center"><Spinner label="Cargando orden" /></div>;
  }

  if (orderQuery.error) {
    return <AlertBanner error={orderQuery.error} />;
  }

  if (!order) {
    return <AlertBanner message="No se encontro la orden solicitada." showCode={false} />;
  }

  const eventName = order.event?.name || order.tickets?.[0]?.ticketType?.event?.name || "Evento";
  const statusConfig = orderStatusMap[order.status] || { label: order.status, className: "bg-slate-100 text-slate-700" };
  const invoiceConfig = order.invoice?.status ? invoiceStatusMap[order.invoice.status] : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Orden {order.orderNumber}</p>
          <h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">Detalle de orden</h1>
          <p className="mt-2 text-sm text-textMuted">{formatDateTime(order.createdAt)} · {order.channel || "WEB"}</p>
        </div>
        <Badge className={statusConfig.className}>{statusConfig.label}</Badge>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="font-heading text-xl font-extrabold uppercase text-ink">Cliente</h2>
            <div className="mt-4 grid gap-3 text-sm text-ink md:grid-cols-2">
              <p><span className="font-semibold">Nombre:</span> {order.buyerName || order.party?.displayName || "-"}</p>
              <p><span className="font-semibold">Email:</span> {order.buyerEmail || order.party?.email || "-"}</p>
              <p><span className="font-semibold">Telefono:</span> {order.buyerPhone || order.party?.phone || "-"}</p>
              <p><span className="font-semibold">Documento:</span> {order.buyerIdType && order.buyerId ? `${order.buyerIdType} · ${order.buyerId}` : "-"}</p>
            </div>
          </Card>

          <Card className="p-6">
            <div className="mb-4 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-heading text-xl font-extrabold uppercase text-ink">Tickets</h2>
                <p className="text-sm text-textMuted">{eventName}</p>
              </div>
            </div>
            <Table columns={ticketColumns} data={order.tickets || []} loading={false} emptyMessage="No hay tickets asociados." />
          </Card>

          <Card className="p-6">
            <h2 className="font-heading text-xl font-extrabold uppercase text-ink">Pago</h2>
            <div className="mt-4 grid gap-4 text-sm text-ink md:grid-cols-2">
              <p><span className="font-semibold">Metodo:</span> {order.paymentMethod || "-"}</p>
              <p><span className="font-semibold">Canal:</span> {order.channel || "WEB"}</p>
              <p><span className="font-semibold">Subtotal:</span> {formatCurrency(order.subtotal)}</p>
              <p><span className="font-semibold">Fees:</span> {formatCurrency(order.feesTotal)}</p>
              <p><span className="font-semibold">IVA:</span> {formatCurrency(order.taxTotal)}</p>
              <p><span className="font-semibold">Total:</span> {formatCurrency(order.total)}</p>
            </div>
            {order.transferValidation ? (
              <div className="mt-5 rounded-[20px] border border-borderSoft bg-surface p-4 text-sm text-ink">
                <p className="font-semibold">Comprobante de transferencia</p>
                <div className="mt-3 space-y-2 text-textMuted">
                  <p>Banco: {order.transferValidation.bankName || "-"}</p>
                  <p>Referencia: {order.transferValidation.referenceNumber || "-"}</p>
                  <p>Verdicto IA: {order.transferValidation.aiVerdict || order.transferValidation.aiAnalysisStatus || "-"}</p>
                </div>
              </div>
            ) : null}
          </Card>

          <Card className="p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-heading text-xl font-extrabold uppercase text-ink">Factura SRI</h2>
                <p className="text-sm text-textMuted">Estado y documentos electronicos</p>
              </div>
              {invoiceConfig ? <Badge className={invoiceConfig.className}>{invoiceConfig.label}</Badge> : <span className="text-sm text-textMuted">Sin factura</span>}
            </div>
            <div className="mt-4 grid gap-3 text-sm text-ink md:grid-cols-2">
              <p><span className="font-semibold">AuthCode:</span> {order.invoice?.authCode || "-"}</p>
              <p><span className="font-semibold">Estado:</span> {order.invoice?.status || "-"}</p>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button variant="outline" disabled={!order.invoice?.rideUrl}><Download className="h-4 w-4" />Descargar RIDE</Button>
              <Button variant="outline" disabled={!order.invoice?.xmlUrl}><FileText className="h-4 w-4" />Descargar XML</Button>
            </div>
          </Card>
        </div>

        <Card className="p-6">
          <div className="flex items-center gap-3">
            <Clock3 className="h-5 w-5 text-primary" />
            <h2 className="font-heading text-xl font-extrabold uppercase text-ink">Historial de auditoria</h2>
          </div>
          {auditQuery.isLoading ? <div className="mt-6"><Spinner label="Cargando historial" /></div> : null}
          {!auditQuery.isLoading && auditItems.length === 0 ? <p className="mt-6 text-sm text-textMuted">Aun no hay movimientos de auditoria para esta orden.</p> : null}
          <div className="mt-6 space-y-5">
            {auditItems.map((item) => (
              <div key={item.id} className="flex gap-4">
                <OutcomeDot outcome={item.outcome} />
                <div className="min-w-0 flex-1 border-l border-borderSoft pl-4">
                  <p className="text-sm font-semibold text-ink">{getAuditActionLabel(item.action)}</p>
                  <p className="mt-1 text-xs uppercase tracking-[0.18em] text-textMuted">{formatDateTime(item.createdAt)}</p>
                  <p className="mt-2 text-sm text-textMuted">{item.partyEmail || item.partyId || "Sistema"}</p>
                  {item.errorCode ? <p className="mt-2 text-xs font-bold uppercase tracking-[0.18em] text-red-600">{item.errorCode}</p> : null}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Modal
        isOpen={Boolean(selectedQr)}
        title={selectedQr?.title || "QR del ticket"}
        onClose={() => setSelectedQr(null)}
        size="lg"
        footer={selectedQr ? <div className="flex justify-end"><a href={selectedQr.image} download="ticket-qr.png"><Button variant="primary"><Download className="h-4 w-4" />Descargar</Button></a></div> : null}
      >
        {selectedQr ? <img src={selectedQr.image} alt={selectedQr.title} className="mx-auto max-h-[70vh] w-full object-contain" /> : null}
      </Modal>
    </div>
  );
}
