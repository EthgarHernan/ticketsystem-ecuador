import { useQuery } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import CategoryFilter from "../../components/event/CategoryFilter";
import EventCard from "../../components/event/EventCard";
import EventGrid from "../../components/event/EventGrid";
import { AlertBanner } from "../../components/ui/AlertBanner";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Pagination from "../../components/ui/Pagination";
import Spinner from "../../components/ui/Spinner";
import { get } from "../../lib/api";

function mapEventForDisplay(event) {
  const category = event.terms?.find((term) => term.taxonomy?.slug === "category")?.name || "Evento";
  const city = event.terms?.find((term) => term.taxonomy?.slug === "city")?.name || "Ecuador";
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

function taxonomyOptions(data, slug) {
  return (data?.data || []).find((taxonomy) => taxonomy.slug === slug)?.terms || [];
}

export default function EventList() {
  const { categoria } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialCategory = categoria && categoria !== "todos" ? categoria : searchParams.get("category") || "";
  const [searchDraft, setSearchDraft] = useState(searchParams.get("search") || "");
  const [categorySlug, setCategorySlug] = useState(initialCategory);
  const [citySlug, setCitySlug] = useState(searchParams.get("city") || "");
  const [page, setPage] = useState(Number(searchParams.get("page") || 1));

  useEffect(() => {
    const next = {};
    if (searchDraft) next.search = searchDraft;
    if (categorySlug) next.category = categorySlug;
    if (citySlug) next.city = citySlug;
    if (page > 1) next.page = String(page);
    setSearchParams(next, { replace: true });
  }, [searchDraft, categorySlug, citySlug, page, setSearchParams]);

  useEffect(() => {
    if (categoria && categoria !== "todos" && categoria !== categorySlug) {
      setCategorySlug(categoria);
      setPage(1);
    }
    if (categoria === "todos" && searchParams.get("category") !== categorySlug) {
      setCategorySlug(searchParams.get("category") || "");
    }
  }, [categoria]);

  const taxonomiesQuery = useQuery({
    queryKey: ["public-taxonomies-list"],
    queryFn: async () => get("/taxonomies"),
  });

  const eventsQuery = useQuery({
    queryKey: ["public-events", searchDraft, categorySlug, citySlug, page],
    queryFn: async () =>
      get("/events", {
        search: searchDraft || undefined,
        category: categorySlug || undefined,
        city: citySlug || undefined,
        page,
        limit: 12,
      }),
  });

  const categoryTerms = useMemo(() => taxonomyOptions(taxonomiesQuery.data, "category"), [taxonomiesQuery.data]);
  const cityTerms = useMemo(() => taxonomyOptions(taxonomiesQuery.data, "city"), [taxonomiesQuery.data]);
  const events = useMemo(() => (eventsQuery.data?.events || []).map(mapEventForDisplay), [eventsQuery.data]);

  function handleSearch(event) {
    event.preventDefault();
    setPage(1);
  }

  function clearFilters() {
    setSearchDraft("");
    setCategorySlug("");
    setCitySlug("");
    setPage(1);
    navigate("/eventos", { replace: true });
  }

  return (
    <div className="bg-surface pb-20">
      <div className="page-shell py-10">
        <Card className="overflow-visible bg-white p-6 md:p-8">
          <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.32em] text-primary">Explorar</p>
              <h1 className="font-heading text-4xl font-extrabold uppercase text-ink">Eventos en cartelera</h1>
            </div>
            <div className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-[0.18em] text-slate-400">
              <SlidersHorizontal size={16} /> filtros activos: {[searchDraft, categorySlug, citySlug].filter(Boolean).length}
            </div>
          </div>

          <form onSubmit={handleSearch} className="flex flex-col gap-3 md:flex-row">
            <input
              type="search"
              className="ticket-input"
              value={searchDraft}
              onChange={(event) => {
                setSearchDraft(event.target.value);
                setPage(1);
              }}
              placeholder="Que evento buscas?"
            />
            <Button type="submit">Buscar</Button>
            <Button type="button" variant="outline" onClick={clearFilters}>Limpiar</Button>
          </form>
        </Card>
      </div>

      <div className="page-shell grid gap-8 lg:grid-cols-[320px_1fr]">
        <aside className="space-y-5">
          <CategoryFilter
            title="Categorias"
            items={categoryTerms.map((item) => ({ label: item.name, value: item.slug }))}
            selectedItems={categorySlug ? [categorySlug] : []}
            onToggle={(value) => {
              const next = categorySlug === value ? "" : value;
              setCategorySlug(next);
              setPage(1);
            }}
          />
          <CategoryFilter
            title="Ciudad"
            items={cityTerms.map((item) => ({ label: item.name, value: item.slug }))}
            selectedItems={citySlug ? [citySlug] : []}
            onToggle={(value) => {
              const next = citySlug === value ? "" : value;
              setCitySlug(next);
              setPage(1);
            }}
            accent="bg-accent"
          />
        </aside>

        <div className="space-y-6">
          {eventsQuery.isError ? <AlertBanner error={eventsQuery.error} /> : null}

          <Card className="px-6 py-5">
            <p className="font-heading text-lg font-extrabold uppercase tracking-[0.12em] text-ink">
              Se han encontrado {eventsQuery.data?.total || 0} evento(s)
            </p>
          </Card>

          {eventsQuery.isLoading ? (
            <div className="flex justify-center py-20">
              <Spinner size="lg" />
            </div>
          ) : null}

          {!eventsQuery.isLoading && !events.length ? (
            <Card className="p-10 text-center">
              <h2 className="font-heading text-2xl font-extrabold uppercase text-ink">No hay eventos para estos filtros</h2>
              <p className="mt-3 text-slate-500">Prueba cambiando la categoria, la ciudad o el texto de busqueda.</p>
            </Card>
          ) : null}

          {events.length ? (
            <>
              <EventGrid>
                {events.map((event) => (
                  <EventCard key={event.id} event={event} ctaLabel="Reservar ticket" />
                ))}
              </EventGrid>
              <Pagination
                page={eventsQuery.data?.page || page}
                totalPages={eventsQuery.data?.totalPages || 1}
                onPageChange={(nextPage) => setPage(nextPage)}
              />
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
