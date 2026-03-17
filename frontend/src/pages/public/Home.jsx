import { ArrowRight, Search } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import EventCard from "../../components/event/EventCard";
import EventGrid from "../../components/event/EventGrid";
import HeroSlider from "../../components/event/HeroSlider";
import { AlertBanner } from "../../components/ui/AlertBanner";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Spinner from "../../components/ui/Spinner";
import { get } from "../../lib/api";
import { useTheme } from "../../hooks/useTheme";

function mapEventForDisplay(event) {
  const category = event.terms?.find((term) => term.taxonomy?.slug === "category")?.name || "Evento";
  const city = event.terms?.find((term) => term.taxonomy?.slug === "city")?.name || event.city || "Ecuador";
  const soldOut = (event.ticketTypes || []).length > 0 && (event.ticketTypes || []).every((ticket) => Number(ticket.available || 0) <= 0);

  return {
    ...event,
    category,
    city,
    venue: event.venue?.name || event.venueText || "Venue por confirmar",
    presale: event.status === "PRESALE",
    soldOut,
  };
}

function EmptyHero() {
  const theme = useTheme();

  return (
    <section className="relative overflow-hidden bg-bgDark">
      <div className="absolute inset-0 bg-hero-fade" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/40 to-transparent" />
      <div className="page-shell relative flex min-h-[72vh] flex-col justify-end gap-8 py-12 text-white md:py-20">
        <div className="max-w-2xl space-y-6">
          <p className="text-xs font-bold uppercase tracking-[0.35em] text-primary">{theme.tagline || "Tu plataforma de eventos"}</p>
          <h1 className="font-heading text-4xl font-extrabold uppercase leading-none md:text-6xl">Vive la proxima experiencia en vivo</h1>
          <p className="max-w-xl text-base leading-7 text-white/80 md:text-lg">Explora conciertos, teatro, capacitaciones y eventos especiales en una sola plataforma.</p>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");

  const featuredQuery = useQuery({
    queryKey: ["public-home-featured"],
    queryFn: async () => get("/events", { featured: "true", limit: 6 }),
  });

  const taxonomiesQuery = useQuery({
    queryKey: ["public-taxonomies-home"],
    queryFn: async () => get("/taxonomies"),
  });

  const featuredEvents = useMemo(
    () => (featuredQuery.data?.events || []).map(mapEventForDisplay),
    [featuredQuery.data],
  );

  const categories = useMemo(() => {
    const taxonomies = taxonomiesQuery.data?.data || [];
    return (taxonomies.find((taxonomy) => taxonomy.slug === "category")?.terms || []).slice(0, 8);
  }, [taxonomiesQuery.data]);

  function handleSearch(event) {
    event.preventDefault();
    const next = query ? `/eventos?search=${encodeURIComponent(query)}` : "/eventos";
    navigate(next);
  }

  return (
    <div>
      {featuredEvents.length ? <HeroSlider events={featuredEvents} /> : <EmptyHero />}

      <section className="relative z-10 -mt-10 pb-8">
        <div className="page-shell">
          <form onSubmit={handleSearch} className="mx-auto flex w-full max-w-4xl items-center gap-3 rounded-full border-2 border-primary bg-white p-2 shadow-ticket">
            <div className="flex flex-1 items-center gap-3 px-4">
              <Search className="text-primary" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Que evento buscas?"
                className="w-full border-none bg-transparent py-3 text-sm outline-none md:text-base"
              />
            </div>
            <Button type="submit" className="px-5 py-3">Buscar</Button>
          </form>
        </div>
      </section>

      <section className="page-shell py-8 md:py-14">
        <Card className="grid gap-6 overflow-hidden bg-gradient-to-r from-primary via-[color:var(--color-secondary)] to-bgDark p-8 text-white md:grid-cols-[1.15fr_0.85fr] md:items-center">
          <div className="space-y-4">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-white/60">Descubre categorias</p>
            <h2 className="font-heading text-3xl font-extrabold uppercase md:text-4xl">Compra boletos para tus eventos favoritos</h2>
            <p className="max-w-xl text-sm leading-7 text-white/80 md:text-base">Revisa la cartelera actual, filtra por ciudad o categoria y reserva tu lugar en minutos.</p>
            <div className="flex flex-wrap gap-3">
              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  className="rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] text-white transition hover:bg-white/20"
                  onClick={() => navigate(`/eventos/${category.slug}`)}
                >
                  {category.name}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-[24px] border border-white/15 bg-black/10 p-6 backdrop-blur">
            <p className="text-sm leading-7 text-white/80">La web publica ya esta conectada con el backend real. Si todavia no hay eventos publicados, esta seccion se llena automaticamente cuando el admin publique los primeros.</p>
          </div>
        </Card>
      </section>

      {featuredQuery.isError ? (
        <section className="page-shell pb-4">
          <AlertBanner variant="warning" error={featuredQuery.error} title="No pudimos cargar la cartelera destacada" />
        </section>
      ) : null}

      {featuredQuery.isLoading ? (
        <section className="bg-bgCardDark py-16 text-white md:py-20">
          <div className="page-shell flex justify-center">
            <Spinner size="lg" />
          </div>
        </section>
      ) : null}

      {featuredEvents.length ? (
        <section className="bg-bgCardDark py-16 text-white md:py-20">
          <div className="page-shell space-y-10">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="mb-3 text-xs font-bold uppercase tracking-[0.32em] text-primary">Cartelera</p>
                <h2 className="section-title">Eventos Destacados</h2>
              </div>
            </div>
            <EventGrid columns="four">
              {featuredEvents.map((event) => (
                <EventCard key={event.id} event={event} dark ctaLabel="Ver evento" />
              ))}
            </EventGrid>
          </div>
        </section>
      ) : null}

      <section className="bg-white py-16 md:py-20">
        <div className="page-shell space-y-10">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.32em] text-accent">Reserva online</p>
              <h2 className="section-title text-ink">Explora la cartelera completa</h2>
            </div>
            <button className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-[0.18em] text-primary" onClick={() => navigate("/eventos")}>Ver todos <ArrowRight size={16} /></button>
          </div>
          <Card className="p-8 text-center">
            <p className="mx-auto max-w-2xl text-sm leading-7 text-slate-500 md:text-base">Usa los filtros de ciudad, categoria y fecha para encontrar el siguiente evento ideal para ti. Cuando no existan eventos publicados, la home se mantiene limpia y lista para actualizarse automaticamente.</p>
          </Card>
        </div>
      </section>
    </div>
  );
}
