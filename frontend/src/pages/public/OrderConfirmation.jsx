import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Clock3, Download, Ticket } from "lucide-react";
import { useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Spinner from "../../components/ui/Spinner";
import { get } from "../../lib/api";

function buildTicketHtml(order) {
  const eventName = order.event?.name || "Evento";
  const rows = (order.tickets || [])
    .map((ticket) => `
      <div style="border:1px solid #ddd;border-radius:16px;padding:16px;margin-bottom:16px;">
        <h3 style="margin:0 0 8px 0;">${ticket.ticketType?.name || "Entrada"}</h3>
        <p style="margin:0 0 8px 0;">Titular: ${ticket.holderName || order.buyerName || "-"}</p>
        ${ticket.qrImageBase64 ? `<img src="${ticket.qrImageBase64}" alt="QR" style="width:180px;height:180px;object-fit:contain;" />` : `<p>Codigo: ${ticket.qrCode}</p>`}
      </div>`)
    .join("");

  return `
    <html>
      <head><meta charset="utf-8" /><title>${order.orderNumber}</title></head>
      <body style="font-family:Arial,sans-serif;padding:24px;">
        <h1>${eventName}</h1>
        <p>Orden: ${order.orderNumber}</p>
        ${rows}
      </body>
    </html>`;
}

export default function OrderConfirmation() {
  const { orderNumber } = useParams();
  const navigate = useNavigate();

  const orderQuery = useQuery({
    queryKey: ["public-order-confirmation", orderNumber],
    queryFn: async () => get(`/orders/${orderNumber}`),
    retry: false,
    refetchInterval: (query) => (query.state.data?.data?.status === "PENDING" ? 5000 : false),
  });

  const order = orderQuery.data?.data;
  const isSuccessState = order?.status === "PAID" || order?.status === "AWAITING_TRANSFER";
  const title = useMemo(() => {
    if (!order) return "No encontramos tu orden";
    if (order.status === "PAID") return "Compra exitosa";
    if (order.status === "AWAITING_TRANSFER") return "Transferencia en validacion";
    return "No pudimos confirmar tu orden";
  }, [order]);

  function downloadTickets() {
    if (!order) {
      return;
    }

    const blob = new Blob([buildTicketHtml(order)], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${order.orderNumber}-tickets.html`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (orderQuery.isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-surface">
        <Spinner size="lg" />
      </div>
    );
  }

  if (orderQuery.isError || !order || !isSuccessState) {
    return (
      <div className="bg-surface py-12 md:py-16">
        <div className="page-shell max-w-3xl">
          <AlertBanner error={orderQuery.error || { message: "La orden aun no esta lista o no existe.", code: "ORD_002", action: "Vuelve a la cartelera y crea un nuevo pedido." }} />
          <div className="mt-6">
            <Button onClick={() => navigate("/eventos")}>Volver a eventos</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-surface py-12 md:py-16">
      <div className="page-shell max-w-4xl space-y-6">
        <Card className="p-8 text-center md:p-12">
          <div className={`mx-auto grid h-24 w-24 place-items-center rounded-full ${order.status === "PAID" ? "bg-emerald-100 text-emerald-600" : "bg-amber-100 text-amber-500"}`}>
            {order.status === "PAID" ? <CheckCircle2 size={54} /> : <Clock3 size={54} />}
          </div>
          <h1 className="mt-6 font-heading text-4xl font-extrabold uppercase text-ink">{title}</h1>
          <p className="mx-auto mt-4 max-w-2xl text-slate-500">
            {order.status === "PAID"
              ? "Tus boletos ya estan disponibles y tambien los recibiras por correo."
              : "Tu transferencia esta siendo validada. Te notificaremos apenas quede aprobada."}
          </p>
          <div className="mt-8 rounded-[22px] bg-white p-6 text-left shadow-soft">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Orden</p>
            <p className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">{order.orderNumber}</p>
            <p className="mt-4 text-sm text-slate-500">Estado actual: <strong>{order.status}</strong></p>
          </div>
        </Card>

        <Card className="p-8">
          <div className="flex items-center gap-3">
            <Ticket className="text-primary" />
            <h2 className="font-heading text-2xl font-extrabold uppercase text-ink">Resumen del evento</h2>
          </div>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <p className="text-sm text-slate-600"><strong>Evento:</strong> {order.event?.name}</p>
            <p className="text-sm text-slate-600"><strong>Venue:</strong> {order.event?.venue || "Por confirmar"}</p>
            <p className="text-sm text-slate-600"><strong>Fecha:</strong> {order.event?.date ? new Date(order.event.date).toLocaleDateString("es-EC") : "Por confirmar"}</p>
            <p className="text-sm text-slate-600"><strong>Total:</strong> ${Number(order.total || 0).toFixed(2)}</p>
          </div>
        </Card>

        <div className="flex flex-wrap gap-3">
          <Button onClick={downloadTickets}><Download className="h-4 w-4" /> Descargar tickets</Button>
          <Button variant="outline" onClick={() => navigate("/mis-tickets")}>Ver mis tickets</Button>
        </div>
      </div>
    </div>
  );
}
