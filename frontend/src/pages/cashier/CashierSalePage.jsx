import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Search, Ticket } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import Spinner from "../../components/ui/Spinner";
import { get, post } from "../../lib/api";

function formatMoney(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

function normalizeEvent(event) {
  return {
    ...event,
    venueLabel: event.venue?.name || event.venueText || "Venue por confirmar",
  };
}

export default function CashierSalePage() {
  const [step, setStep] = useState(1);
  const [search, setSearch] = useState("");
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [quantities, setQuantities] = useState({});
  const [buyer, setBuyer] = useState({ buyerName: "", buyerId: "", buyerEmail: "", buyerPhone: "" });
  const [amountReceived, setAmountReceived] = useState("");
  const [completedOrder, setCompletedOrder] = useState(null);

  const eventsQuery = useQuery({
    queryKey: ["cashier-sale-events", search],
    queryFn: async () => get("/events", { search, status: "PUBLISHED", limit: 20 }),
  });

  const pricingQuery = useQuery({
    queryKey: ["cashier-sale-pricing", selectedEvent?.id, quantities],
    queryFn: async () => {
      const ticketSelections = Object.entries(quantities)
        .map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity: Number(quantity) }))
        .filter((item) => item.quantity > 0);
      return get("/orders/pricing-preview", {
        eventId: selectedEvent.id,
        tickets: JSON.stringify(ticketSelections),
        method: "CASH",
        channel: "CASHIER",
      });
    },
    enabled: Boolean(selectedEvent && Object.values(quantities).some((value) => Number(value) > 0)),
  });

  const saleMutation = useMutation({
    mutationFn: async () => {
      const ticketSelections = Object.entries(quantities)
        .map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity: Number(quantity) }))
        .filter((item) => item.quantity > 0);

      return post("/orders/cash", {
        eventId: selectedEvent.id,
        ticketSelections,
        channel: "CASHIER",
        buyerName: buyer.buyerName,
        buyerId: buyer.buyerId,
        buyerEmail: buyer.buyerEmail || undefined,
        buyerPhone: buyer.buyerPhone || undefined,
        paymentMethod: "CASH",
      });
    },
    onSuccess: (response) => {
      setCompletedOrder(response.order || response.data?.order || response);
      setStep(4);
      toast.success("Venta registrada correctamente.");
    },
    onError: (error) => toast.error(error.message || "No se pudo registrar la venta."),
  });

  const events = useMemo(() => (eventsQuery.data?.events || []).map(normalizeEvent), [eventsQuery.data]);
  const ticketSelections = useMemo(
    () => Object.entries(quantities).map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity: Number(quantity) })).filter((item) => item.quantity > 0),
    [quantities],
  );
  const pricing = pricingQuery.data || { subtotal: 0, feesTotal: 0, taxTotal: 0, total: 0 };
  const change = Number(amountReceived || 0) - Number(pricing.total || 0);

  useEffect(() => {
    setAmountReceived("");
  }, [step]);

  function updateQuantity(ticketType, delta) {
    const current = Number(quantities[ticketType.id] || 0);
    const next = Math.max(0, Math.min(current + delta, Number(ticketType.available || 0)));
    setQuantities((state) => ({ ...state, [ticketType.id]: next }));
  }

  function resetSale() {
    setStep(1);
    setSearch("");
    setSelectedEvent(null);
    setQuantities({});
    setBuyer({ buyerName: "", buyerId: "", buyerEmail: "", buyerPhone: "" });
    setAmountReceived("");
    setCompletedOrder(null);
  }

  if (step === 4 && completedOrder) {
    return (
      <Card className="mx-auto max-w-4xl p-10 text-center">
        <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-600" />
        <h1 className="mt-6 font-heading text-4xl font-extrabold uppercase text-ink">Venta exitosa</h1>
        <p className="mt-3 text-slate-500">Orden {completedOrder.orderNumber || completedOrder.id} registrada correctamente.</p>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {(completedOrder.tickets || []).map((ticket) => (
            <div key={ticket.id} className="rounded-[24px] border border-borderSoft bg-white p-5 text-left">
              <p className="font-heading text-lg font-extrabold uppercase text-ink">{ticket.ticketType?.name || "Entrada"}</p>
              <p className="mt-2 text-sm text-slate-500">Titular: {ticket.holderName || completedOrder.buyerName}</p>
              <div className="mt-4 flex items-center justify-center rounded-[20px] bg-surface p-4">
                {ticket.qrImageBase64 ? <img src={ticket.qrImageBase64} alt={ticket.qrCode} className="h-36 w-36 object-contain" /> : <p className="text-xs text-slate-500">QR pendiente</p>}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button onClick={() => window.print()}>Imprimir ticket</Button>
          <Button variant="outline" onClick={resetSale}>Nueva venta</Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex flex-wrap gap-2">
          {[1, 2, 3].map((currentStep) => (
            <div key={currentStep} className={`rounded-full px-4 py-2 text-sm font-bold uppercase tracking-[0.12em] ${step === currentStep ? "bg-primary text-white" : "bg-surface text-slate-500"}`}>
              Paso {currentStep}
            </div>
          ))}
        </div>
      </Card>

      {step === 1 ? (
        <Card className="p-8">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.24em] text-primary">Paso 1</p>
          <h1 className="font-heading text-3xl font-extrabold uppercase text-ink">Buscar evento</h1>
          <div className="mt-6 flex flex-col gap-3 md:flex-row">
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por nombre del evento" className="flex-1" />
            <Button><Search className="h-4 w-4" /> Buscar</Button>
          </div>

          {eventsQuery.isLoading ? <div className="mt-8 flex justify-center"><Spinner /></div> : null}
          {eventsQuery.isError ? <AlertBanner error={eventsQuery.error} className="mt-6" /> : null}

          <div className="mt-6 grid gap-4">
            {events.map((event) => (
              <button
                key={event.id}
                type="button"
                className="rounded-[24px] border border-borderSoft bg-white p-5 text-left transition hover:border-primary hover:shadow-soft"
                onClick={() => {
                  setSelectedEvent(event);
                  setQuantities({});
                  setStep(2);
                }}
              >
                <p className="font-heading text-2xl font-extrabold uppercase text-ink">{event.name}</p>
                <p className="mt-2 text-sm text-slate-500">{new Date(event.date).toLocaleDateString("es-EC")} · {event.venueLabel}</p>
              </button>
            ))}
          </div>
        </Card>
      ) : null}

      {step === 2 && selectedEvent ? (
        <Card className="p-8">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.24em] text-primary">Paso 2</p>
          <h1 className="font-heading text-3xl font-extrabold uppercase text-ink">Seleccionar entradas</h1>
          <p className="mt-2 text-slate-500">{selectedEvent.name}</p>

          <div className="mt-6 grid gap-4">
            {(selectedEvent.ticketTypes || []).map((ticketType) => (
              <div key={ticketType.id} className="rounded-[24px] border border-borderSoft bg-white p-5">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="font-heading text-2xl font-extrabold uppercase text-ink">{ticketType.name}</p>
                    <p className="mt-2 text-sm text-slate-500">Disponibles: {ticketType.available}</p>
                    <p className="mt-3 text-2xl font-black text-primary">{formatMoney(ticketType.price)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button type="button" className="grid h-12 w-12 place-items-center rounded-full border border-borderSoft text-xl font-bold" onClick={() => updateQuantity(ticketType, -1)}>-</button>
                    <span className="min-w-10 text-center text-2xl font-black text-ink">{Number(quantities[ticketType.id] || 0)}</span>
                    <button type="button" className="grid h-12 w-12 place-items-center rounded-full border border-primary bg-primary text-xl font-bold text-white" onClick={() => updateQuantity(ticketType, 1)}>+</button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <Input label="Nombre completo" value={buyer.buyerName} onChange={(event) => setBuyer((current) => ({ ...current, buyerName: event.target.value }))} />
            <Input label="Cedula o RUC" value={buyer.buyerId} onChange={(event) => setBuyer((current) => ({ ...current, buyerId: event.target.value }))} />
            <Input label="Email (opcional)" type="email" value={buyer.buyerEmail} onChange={(event) => setBuyer((current) => ({ ...current, buyerEmail: event.target.value }))} />
            <Input label="Telefono (opcional)" value={buyer.buyerPhone} onChange={(event) => setBuyer((current) => ({ ...current, buyerPhone: event.target.value }))} />
          </div>

          <div className="mt-8 rounded-[24px] bg-surface p-5 text-sm text-slate-600">
            <div className="flex items-center justify-between"><span>Subtotal</span><span>{formatMoney(pricing.subtotal)}</span></div>
            <div className="mt-2 flex items-center justify-between"><span>Fees</span><span>{formatMoney(pricing.feesTotal)}</span></div>
            <div className="mt-2 flex items-center justify-between"><span>IVA</span><span>{formatMoney(pricing.taxTotal)}</span></div>
            <div className="mt-3 flex items-center justify-between text-xl font-black text-primary"><span>Total</span><span>{formatMoney(pricing.total)}</span></div>
          </div>

          <div className="mt-6 flex justify-between gap-3">
            <Button variant="outline" onClick={() => setStep(1)}>Volver</Button>
            <Button onClick={() => setStep(3)} disabled={!ticketSelections.length || !buyer.buyerName || !buyer.buyerId}>Continuar</Button>
          </div>
        </Card>
      ) : null}

      {step === 3 && selectedEvent ? (
        <Card className="p-8">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.24em] text-primary">Paso 3</p>
          <h1 className="font-heading text-3xl font-extrabold uppercase text-ink">Cobro</h1>
          <div className="mt-8 rounded-[28px] border border-primary/20 bg-primary/5 p-8 text-center">
            <p className="text-sm font-bold uppercase tracking-[0.14em] text-slate-500">Total a cobrar</p>
            <p className="mt-3 text-6xl font-black text-primary">{formatMoney(pricing.total)}</p>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <Input label="Monto recibido" type="number" step="0.01" value={amountReceived} onChange={(event) => setAmountReceived(event.target.value)} />
            <div className={`rounded-[24px] border p-5 ${change >= 0 ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"}`}>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">{change >= 0 ? "Vuelto" : "Faltante"}</p>
              <p className={`mt-3 text-4xl font-black ${change >= 0 ? "text-emerald-700" : "text-red-600"}`}>{formatMoney(Math.abs(change))}</p>
            </div>
          </div>

          {saleMutation.isError ? <AlertBanner error={saleMutation.error} className="mt-6" /> : null}

          <div className="mt-6 flex justify-between gap-3">
            <Button variant="outline" onClick={() => setStep(2)}>Volver</Button>
            <Button loading={saleMutation.isPending} disabled={change < 0} onClick={() => saleMutation.mutate()}>
              <Ticket className="h-4 w-4" />
              Confirmar venta
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
