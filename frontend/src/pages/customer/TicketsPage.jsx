import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarDays, Download, QrCode, Ticket } from "lucide-react";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Modal from "../../components/ui/Modal";
import Spinner from "../../components/ui/Spinner";
import { get } from "../../lib/api";

function ticketVariant(status) {
  return { VALID: "success", USED: "neutral", CANCELLED: "danger" }[status] || "neutral";
}

function ticketLabel(status) {
  return { VALID: "Valido", USED: "Utilizado", CANCELLED: "Cancelado" }[status] || status;
}

export default function TicketsPage() {
  const [tab, setTab] = useState("upcoming");
  const [selectedTicket, setSelectedTicket] = useState(null);
  const ticketsQuery = useQuery({ queryKey: ["customer-tickets"], queryFn: () => get("/customer/tickets") });

  const { upcoming, past } = useMemo(() => {
    const now = new Date();
    const data = ticketsQuery.data?.data || [];
    return {
      upcoming: data.filter((ticket) => new Date(ticket.event?.date || 0) >= now),
      past: data.filter((ticket) => new Date(ticket.event?.date || 0) < now),
    };
  }, [ticketsQuery.data]);

  const rows = tab === "upcoming" ? upcoming : past;

  function printTicket(ticket) {
    const qr = ticket.qrImageBase64 || "";
    const popup = window.open("", "_blank", "width=480,height=720");
    if (!popup) return;
    popup.document.write(`<html><head><title>${ticket.event?.name || "Ticket"}</title></head><body style="font-family:Arial;padding:24px;text-align:center"><h1>${ticket.event?.name || "Evento"}</h1><p>${ticket.ticketType?.name || "Entrada"}</p><p>${ticket.holderName || "Titular"}</p>${qr ? `<img src="${qr}" style="max-width:280px;width:100%" />` : `<div style="padding:24px;border:1px dashed #999">${ticket.qrCode || "QR pendiente"}</div>`}</body></html>`);
    popup.document.close();
    popup.focus();
    popup.print();
  }

  if (ticketsQuery.isLoading) return <div className="flex min-h-[40vh] items-center justify-center"><Spinner size="lg" /></div>;
  if (ticketsQuery.error) return <AlertBanner error={ticketsQuery.error} />;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Mis tickets</p>
        <h1 className="mt-2 text-3xl font-black text-ink">Tus entradas</h1>
      </div>
      <div className="flex gap-3">
        <Button variant={tab === "upcoming" ? "primary" : "outline"} onClick={() => setTab("upcoming")}>Proximos</Button>
        <Button variant={tab === "past" ? "primary" : "outline"} onClick={() => setTab("past")}>Pasados</Button>
      </div>
      {!rows.length ? (
        <Card className="p-10 text-center">
          <Ticket className="mx-auto h-16 w-16 text-textMuted" />
          <h2 className="mt-4 text-2xl font-black text-ink">No hay tickets en esta seccion</h2>
          <p className="mt-2 text-textMuted">Tus entradas apareceran aqui cuando completes una compra.</p>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((ticket) => (
            <Card key={ticket.id} className="overflow-hidden">
              <div className="grid gap-0 md:grid-cols-[160px_minmax(0,1fr)]">
                <div className="grid min-h-40 place-items-center bg-surface text-textMuted">
                  {ticket.event?.imageUrl ? <img src={ticket.event.imageUrl} alt={ticket.event.name} className="h-full w-full object-cover" /> : <Ticket className="h-12 w-12" />}
                </div>
                <div className="p-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="text-lg font-black text-ink">{ticket.event?.name || "Evento"}</h3>
                    <Badge variant={ticketVariant(ticket.status)}>{ticketLabel(ticket.status)}</Badge>
                  </div>
                  <div className="mt-3 space-y-2 text-sm text-textMuted">
                    <p className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4" />{ticket.event?.date ? format(new Date(ticket.event.date), "dd/MM/yyyy HH:mm", { locale: es }) : "Fecha por confirmar"}</p>
                    <p>{ticket.event?.venueText || "Venue por confirmar"}</p>
                    <p>{ticket.ticketType?.name || "Entrada"}</p>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-3">
                    {ticket.status === "VALID" ? (
                      <>
                        <Button variant="outline" onClick={() => setSelectedTicket(ticket)}><QrCode className="h-4 w-4" />Ver QR</Button>
                        <Button onClick={() => printTicket(ticket)}><Download className="h-4 w-4" />Descargar</Button>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Modal isOpen={Boolean(selectedTicket)} onClose={() => setSelectedTicket(null)} title="Codigo QR del ticket" size="md">
        {selectedTicket ? (
          <div className="space-y-4 text-center">
            {selectedTicket.qrImageBase64 ? (
              <img src={selectedTicket.qrImageBase64} alt={selectedTicket.qrCode} className="mx-auto max-h-[60vh] rounded-3xl border border-borderSoft bg-white p-4" />
            ) : (
              <div className="rounded-3xl border border-dashed border-borderSoft p-10 text-textMuted">{selectedTicket.qrCode || "QR pendiente"}</div>
            )}
            <p className="text-sm text-textMuted">{selectedTicket.event?.name}</p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
