import { useQuery } from "@tanstack/react-query";
import { CalendarDays, FileText, MapPin, QrCode } from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Spinner from "../../components/ui/Spinner";
import { get } from "../../lib/api";
import { useAuth } from "../../hooks/useAuth";

function ticketVariant(status) {
  if (status === "VALID") return "success";
  if (status === "USED") return "warning";
  if (status === "CANCELLED") return "neutral";
  return "info";
}

export default function MyTickets() {
  const { party } = useAuth();
  const ordersQuery = useQuery({
    queryKey: ["customer-orders-public"],
    queryFn: async () => get("/customer/orders", { page: 1, limit: 50 }),
  });

  const orders = ordersQuery.data?.data || [];

  return (
    <div className="bg-surface py-12 md:py-16">
      <div className="page-shell space-y-8">
        <div>
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.32em] text-primary">Historial</p>
          <h1 className="font-heading text-4xl font-extrabold uppercase text-ink">Mis Tickets</h1>
          <p className="mt-3 text-slate-500">Resumen de ordenes para {party?.email || "tu cuenta"}</p>
        </div>

        {ordersQuery.isLoading ? (
          <div className="flex justify-center py-20"><Spinner size="lg" /></div>
        ) : null}

        {!ordersQuery.isLoading && !orders.length ? (
          <Card className="p-10 text-center">
            <FileText className="mx-auto mb-4 text-primary" size={40} />
            <h2 className="font-heading text-2xl font-extrabold uppercase text-ink">Aun no has comprado entradas</h2>
            <p className="mt-3 text-slate-500">Cuando completes tu primera compra, tus boletos apareceran aqui.</p>
            <div className="mt-6">
              <Link to="/eventos"><Button>Ver eventos</Button></Link>
            </div>
          </Card>
        ) : null}

        <div className="space-y-6">
          {orders.map((order) => (
            <Card key={order.id} className="p-6 md:p-8">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Badge variant={order.status === "PAID" ? "success" : order.status === "AWAITING_TRANSFER" ? "info" : "neutral"}>{order.status.replaceAll("_", " ")}</Badge>
                    <span className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">{order.orderNumber}</span>
                  </div>
                  <h2 className="mt-3 font-heading text-2xl font-extrabold uppercase text-ink">{order.tickets?.[0]?.ticketType?.event?.name || "Evento"}</h2>
                  <div className="mt-3 space-y-2 text-sm text-slate-500">
                    <p className="flex items-center gap-2"><CalendarDays size={16} /> {order.tickets?.[0]?.ticketType?.event?.date ? new Date(order.tickets[0].ticketType.event.date).toLocaleDateString("es-EC") : "Por confirmar"}</p>
                    <p className="flex items-center gap-2"><MapPin size={16} /> {order.tickets?.[0]?.ticketType?.event?.venueText || "Venue por confirmar"}</p>
                  </div>
                </div>
                <Link to={`/orden/${order.orderNumber}`}>
                  <Button variant="outline">Ver detalle</Button>
                </Link>
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {(order.tickets || []).map((ticket) => (
                  <div key={ticket.id} className="rounded-[24px] border border-borderSoft bg-white p-5 shadow-soft">
                    <div className="mb-4 flex items-center justify-between gap-2">
                      <p className="font-heading text-lg font-extrabold uppercase text-ink">{ticket.ticketType?.name || "Entrada"}</p>
                      <Badge variant={ticketVariant(ticket.status)}>{ticket.status}</Badge>
                    </div>
                    <p className="text-sm text-slate-500">Titular: {ticket.holderName || order.buyerName}</p>
                    <div className="mt-4 flex min-h-[180px] items-center justify-center rounded-[20px] bg-surface p-4">
                      {ticket.qrImageBase64 ? (
                        <img src={ticket.qrImageBase64} alt={`QR ${ticket.qrCode}`} className="h-40 w-40 object-contain" />
                      ) : (
                        <div className="text-center text-slate-400">
                          <QrCode className="mx-auto h-10 w-10 text-primary" />
                          <p className="mt-3 text-xs uppercase tracking-[0.18em]">Codigo: {ticket.qrCode}</p>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
