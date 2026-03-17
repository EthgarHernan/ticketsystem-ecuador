import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ChevronDown, ChevronUp, ShoppingBag } from "lucide-react";
import { Link } from "react-router-dom";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Spinner from "../../components/ui/Spinner";
import { get } from "../../lib/api";

function statusVariant(status) {
  return { PAID: "success", AWAITING_TRANSFER: "warning", CANCELLED: "danger", PENDING: "neutral" }[status] || "neutral";
}

function statusLabel(status) {
  return { PAID: "Pagado", AWAITING_TRANSFER: "Pendiente", CANCELLED: "Cancelado", PENDING: "En proceso" }[status] || status;
}

export default function OrdersPage() {
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState(null);
  const ordersQuery = useQuery({ queryKey: ["customer-orders", page], queryFn: () => get("/customer/orders", { page, limit: 10 }) });

  const orders = ordersQuery.data?.data || [];
  const totalTickets = useMemo(() => orders.reduce((sum, order) => sum + (order.tickets?.length || 0), 0), [orders]);

  if (ordersQuery.isLoading) return <div className="flex min-h-[40vh] items-center justify-center"><Spinner size="lg" /></div>;
  if (ordersQuery.error) return <AlertBanner error={ordersQuery.error} />;

  if (!orders.length) {
    return (
      <Card className="p-10 text-center">
        <ShoppingBag className="mx-auto h-16 w-16 text-textMuted" />
        <h1 className="mt-4 text-2xl font-black text-ink">Aun no tienes compras</h1>
        <p className="mt-2 text-textMuted">Cuando compres tus entradas las veras aqui.</p>
        <Link to="/eventos" className="mt-6 inline-flex"><Button>Ver eventos</Button></Link>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Mis ordenes</p>
          <h1 className="mt-2 text-3xl font-black text-ink">Historial de compras</h1>
        </div>
        <div className="rounded-2xl bg-white px-4 py-3 text-right shadow-soft">
          <p className="text-xs uppercase tracking-[0.2em] text-textMuted">Tickets en esta pagina</p>
          <p className="text-xl font-black text-ink">{totalTickets}</p>
        </div>
      </div>
      {orders.map((order) => {
        const event = order.tickets?.[0]?.ticketType?.event;
        const isExpanded = expandedId === order.id;
        return (
          <Card key={order.id} className="p-5">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-lg font-black text-ink">#{order.orderNumber}</h2>
                  <Badge variant={statusVariant(order.status)}>{statusLabel(order.status)}</Badge>
                </div>
                <p className="mt-2 text-base font-semibold text-ink">{event?.name || "Evento no disponible"}</p>
                <p className="mt-1 text-sm text-textMuted">{event?.date ? format(new Date(event.date), "dd/MM/yyyy HH:mm", { locale: es }) : "Fecha por confirmar"}</p>
                <p className="mt-1 text-sm text-textMuted">{order.tickets?.length || 0} ticket(s) • ${Number(order.total || 0).toFixed(2)}</p>
              </div>
              <div className="flex flex-col items-start gap-2 md:items-end">
                <p className="text-sm text-textMuted">Compra: {format(new Date(order.createdAt), "dd/MM/yyyy HH:mm", { locale: es })}</p>
                <Button variant="outline" onClick={() => setExpandedId(isExpanded ? null : order.id)}>
                  {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  {isExpanded ? "Ocultar detalle" : "Ver detalle"}
                </Button>
              </div>
            </div>
            {isExpanded ? (
              <div className="mt-5 grid gap-5 border-t border-borderSoft pt-5 lg:grid-cols-[1.4fr_1fr]">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-[0.2em] text-primary">Tickets</h3>
                  <div className="mt-3 space-y-3">
                    {(order.tickets || []).map((ticket) => (
                      <div key={ticket.id} className="rounded-2xl bg-surface p-4">
                        <p className="font-semibold text-ink">{ticket.ticketType?.name || "Entrada"}</p>
                        <p className="text-sm text-textMuted">Titular: {ticket.holderName || order.buyerName || "Sin nombre"}</p>
                        <p className="text-sm text-textMuted">Estado: {ticket.status}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-3 rounded-2xl bg-surface p-4">
                  <h3 className="text-sm font-black uppercase tracking-[0.2em] text-primary">Desglose</h3>
                  <div className="space-y-2 text-sm text-ink">
                    <div className="flex justify-between"><span>Subtotal</span><span>${Number(order.subtotal || 0).toFixed(2)}</span></div>
                    <div className="flex justify-between"><span>Fees</span><span>${Number(order.feesTotal || 0).toFixed(2)}</span></div>
                    <div className="flex justify-between"><span>IVA</span><span>${Number(order.taxTotal || 0).toFixed(2)}</span></div>
                    <div className="flex justify-between border-t border-borderSoft pt-2 font-black"><span>Total</span><span>${Number(order.total || 0).toFixed(2)}</span></div>
                    <div className="flex justify-between"><span>Factura</span><span>{order.invoiceStatus || "Sin factura"}</span></div>
                  </div>
                  {order.status === "PAID" ? <Button className="w-full" onClick={() => window.print()}>Descargar tickets</Button> : null}
                </div>
              </div>
            ) : null}
          </Card>
        );
      })}
      {ordersQuery.data?.totalPages > 1 ? (
        <div className="flex justify-center gap-3">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage((current) => Math.max(current - 1, 1))}>Anterior</Button>
          <Button variant="outline" disabled={page >= ordersQuery.data.totalPages} onClick={() => setPage((current) => Math.min(current + 1, ordersQuery.data.totalPages))}>Siguiente</Button>
        </div>
      ) : null}
    </div>
  );
}
