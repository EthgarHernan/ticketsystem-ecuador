import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarDays, Clock3, MapPin, Ticket } from "lucide-react";
import { format, parseISO } from "date-fns";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Spinner from "../../components/ui/Spinner";
import { useAuth } from "../../hooks/useAuth";
import { get, post } from "../../lib/api";

function buildTicketSelections(ticketTypes, quantities) {
  return ticketTypes
    .map((ticketType) => ({
      ticketTypeId: ticketType.id,
      quantity: Number(quantities[ticketType.id] || 0),
    }))
    .filter((ticketType) => ticketType.quantity > 0);
}

export default function EventDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const [quantities, setQuantities] = useState({});

  const eventQuery = useQuery({
    queryKey: ["public-event-detail", slug],
    queryFn: async () => get(`/events/${slug}`),
    retry: false,
  });

  useEffect(() => {
    if (eventQuery.isError) {
      navigate("/eventos", { replace: true });
    }
  }, [eventQuery.isError, navigate]);

  const createOrderMutation = useMutation({
    mutationFn: async () => {
      const event = eventQuery.data?.data;
      const ticketSelections = buildTicketSelections(event.ticketTypes || [], quantities);

      if (!ticketSelections.length) {
        throw {
          code: "ORD_001",
          message: "Selecciona al menos una entrada para continuar.",
          action: "Elige la cantidad deseada antes de avanzar.",
        };
      }

      return post("/orders/web", {
        eventId: event.id,
        ticketSelections,
        paymentMethod: "TRANSFER",
      });
    },
    onSuccess: (response) => {
      navigate(`/checkout/${response.orderNumber}`);
    },
    onError: (error) => {
      toast.error(error.message || "No se pudo iniciar tu pedido.");
    },
  });

  const event = eventQuery.data?.data;
  const selectedSummary = useMemo(() => {
    const ticketTypes = event?.ticketTypes || [];
    const selected = ticketTypes.filter((ticketType) => Number(quantities[ticketType.id] || 0) > 0);
    const subtotal = selected.reduce((sum, ticketType) => sum + Number(ticketType.price || 0) * Number(quantities[ticketType.id] || 0), 0);

    return {
      selected,
      subtotal,
      count: selected.reduce((sum, ticketType) => sum + Number(quantities[ticketType.id] || 0), 0),
    };
  }, [event, quantities]);

  function changeQuantity(ticketType, delta) {
    const current = Number(quantities[ticketType.id] || 0);
    const next = Math.max(0, Math.min(current + delta, Math.min(ticketType.available || 0, ticketType.maxPerOrder || 10)));
    setQuantities((state) => ({ ...state, [ticketType.id]: next }));
  }

  function handlePurchase() {
    if (!isAuthenticated) {
      navigate("/login", { state: { from: location.pathname } });
      return;
    }

    createOrderMutation.mutate();
  }

  if (eventQuery.isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-white">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!event) {
    return null;
  }

  return (
    <div className="bg-white py-12 md:py-16">
      <div className="page-shell grid gap-10 xl:grid-cols-[1.25fr_0.75fr]">
        <div className="space-y-8">
          <img src={event.imageUrl} alt={event.name} className="h-[540px] w-full rounded-[28px] object-cover shadow-ticket" />

          <Card className="p-7">
            <div className="mb-5 flex items-center gap-3">
              <Ticket className="text-primary" />
              <h2 className="font-heading text-3xl font-extrabold uppercase text-ink">Localidades</h2>
            </div>
            <div className="space-y-4">
              {(event.ticketTypes || []).map((ticketType) => {
                const quantity = Number(quantities[ticketType.id] || 0);
                const soldOut = Number(ticketType.available || 0) <= 0;
                const now = new Date();

                // Estado de venta por fechas
                const saleStarts = ticketType.saleStartsAt ? new Date(ticketType.saleStartsAt) : null;
                const saleEnds = ticketType.saleEndsAt ? new Date(ticketType.saleEndsAt) : null;
                const saleNotStarted = saleStarts && now < saleStarts;
                const saleEnded = saleEnds && now > saleEnds;
                const inPresale = saleEnds && now < saleEnds;
                const hoursLeft = saleEnds ? Math.max(0, Math.floor((saleEnds - now) / 1000 / 60 / 60)) : null;
                const showCountdown = inPresale && hoursLeft !== null && hoursLeft <= 48;
                const blocked = soldOut || saleNotStarted || saleEnded;

                return (
                  <Card key={ticketType.id} className={`p-5 ${saleEnded ? "opacity-50" : ""}`}>
                    <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-heading text-2xl font-extrabold uppercase text-ink">{ticketType.name}</h3>

                          {soldOut && <Badge variant="danger">Agotado</Badge>}
                          {!soldOut && saleEnded && <Badge variant="danger">Venta cerrada</Badge>}
                          {!soldOut && saleNotStarted && <Badge variant="info">Proximamente</Badge>}
                          {!soldOut && !saleEnded && !saleNotStarted && inPresale && (
                            <Badge variant="warning" className="animate-pulse bg-amber-500 text-white">
                              PREVENTA
                            </Badge>
                          )}
                          {!soldOut && !saleEnded && !saleNotStarted && !inPresale && (
                            <Badge variant="info">Disponibles: {ticketType.available}</Badge>
                          )}
                        </div>

                        {showCountdown && (
                          <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                            <span>⏱</span>
                            <span>
                              {hoursLeft >= 24
                                ? `Preventa termina en ${Math.floor(hoursLeft / 24)}d ${hoursLeft % 24}h`
                                : `Preventa termina en ${hoursLeft}h`}
                            </span>
                          </div>
                        )}

                        {saleNotStarted && saleStarts && (
                          <p className="mt-2 text-xs text-slate-400">
                            Venta inicia: {saleStarts.toLocaleDateString("es-EC", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}
                          </p>
                        )}

                        <p className="mt-2 text-sm text-slate-500">{ticketType.description || "Selecciona tu localidad preferida."}</p>
                        <p className="mt-3 text-lg font-black text-primary">${Number(ticketType.price || 0).toFixed(2)}</p>
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          className="grid h-11 w-11 place-items-center rounded-full border border-borderSoft text-xl font-bold disabled:opacity-30"
                          onClick={() => changeQuantity(ticketType, -1)}
                          disabled={blocked}
                        >
                          -
                        </button>
                        <span className="min-w-10 text-center text-lg font-black text-ink">{quantity}</span>
                        <button
                          type="button"
                          className="grid h-11 w-11 place-items-center rounded-full border border-primary bg-primary text-xl font-bold text-white disabled:opacity-40"
                          onClick={() => changeQuantity(ticketType, 1)}
                          disabled={blocked}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          </Card>

          {event.notes ? (
            <div className="rounded-[24px] border border-accent/20 bg-accent/5 p-6 text-sm leading-7 text-accent">
              <span className="font-bold">{event.notes}</span>
            </div>
          ) : null}

          <Card className="p-7">
            <h2 className="font-heading text-3xl font-extrabold uppercase text-ink">Sinopsis</h2>
            <p className="mt-4 text-base leading-8 text-slate-600">{event.synopsis || event.description}</p>
          </Card>
        </div>

        <aside className="xl:sticky xl:top-28 xl:self-start">
          <Card className="p-7">
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.3em] text-primary">Evento</p>
            <h1 className="font-heading text-4xl font-extrabold uppercase leading-none text-ink">{event.name}</h1>
            <div className="my-8 space-y-5 text-sm text-slate-600">
              <div className="flex items-center gap-3 border-b border-dashed border-borderSoft pb-4"><CalendarDays className="text-primary" size={18} /> {event.date ? format(parseISO(event.date), "dd MMM yyyy") : "Por confirmar"}</div>
              <div className="flex items-center gap-3 border-b border-dashed border-borderSoft pb-4"><Clock3 className="text-primary" size={18} /> {event.time || "Por confirmar"}</div>
              <div className="flex items-center gap-3 border-b border-dashed border-borderSoft pb-4"><MapPin className="text-primary" size={18} /> {event.venue?.name || event.venueText || "Venue por confirmar"}</div>
            </div>

            {createOrderMutation.isError ? <AlertBanner error={createOrderMutation.error} className="mb-5" /> : null}

            <div className="space-y-3 rounded-[24px] bg-surface p-5 text-sm text-slate-600">
              <div className="flex items-center justify-between"><span>Entradas seleccionadas</span><span>{selectedSummary.count}</span></div>
              <div className="flex items-center justify-between"><span>Subtotal estimado</span><span className="font-black text-primary">${selectedSummary.subtotal.toFixed(2)}</span></div>
              <p className="text-xs text-slate-500">La orden inicial se crea con flujo de transferencia para reservar tu stock. Luego podras continuar desde checkout.</p>
            </div>

            {new Date(event.date) < new Date() ? (
              <div className="mt-6 w-full rounded-lg bg-gray-100 px-4 py-4 text-center">
                <p className="text-sm font-semibold uppercase tracking-widest text-gray-400">
                  Este evento ya finalizó
                </p>
              </div>
            ) : (
              <Button
                className="mt-6 w-full"
                onClick={handlePurchase}
                loading={createOrderMutation.isPending}
              >
                Reservar ahora
              </Button>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}



