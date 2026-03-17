import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Pencil, Plus, Search, Star, StarOff, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import Table from "../../components/ui/Table";
import { del, get, put } from "../../lib/api";

const PAGE_SIZE = 10;
const ALL_STATUSES = ["DRAFT", "PRESALE", "PUBLISHED", "CANCELLED"];

function formatDate(value) {
  if (!value) {
    return "-";
  }

  try {
    return new Intl.DateTimeFormat("es-EC", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(value));
  } catch (_error) {
    return value;
  }
}

function statusVariant(status) {
  switch (status) {
    case "PUBLISHED":
      return "success";
    case "PRESALE":
      return "warning";
    case "CANCELLED":
      return "danger";
    default:
      return "neutral";
  }
}

function statusLabel(status) {
  switch (status) {
    case "PUBLISHED":
      return "Publicado";
    case "PRESALE":
      return "Preventa";
    case "CANCELLED":
      return "Cancelado";
    default:
      return "Borrador";
  }
}

function buildAssetUrl(url) {
  if (!url) {
    return null;
  }

  if (/^https?:\/\//i.test(url)) {
    return url;
  }

  return `http://localhost:3001${url}`;
}

async function fetchEventsList({ search, status, page }) {
  if (status && status !== "ALL") {
    return get("/events", {
      search: search || undefined,
      status,
      page,
      limit: PAGE_SIZE,
    });
  }

  const responses = await Promise.all(
    ALL_STATUSES.map((eventStatus) =>
      get("/events", {
        search: search || undefined,
        status: eventStatus,
        page: 1,
        limit: 100,
      }),
    ),
  );

  const merged = responses
    .flatMap((response) => response.events || [])
    .filter((event, index, collection) => collection.findIndex((item) => item.id === event.id) === index)
    .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

  const total = merged.length;
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  const start = (page - 1) * PAGE_SIZE;

  return {
    events: merged.slice(start, start + PAGE_SIZE),
    total,
    page,
    totalPages,
  };
}

export default function EventsListPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const [confirmState, setConfirmState] = useState({ type: null, event: null });

  const eventsQuery = useQuery({
    queryKey: ["admin-events", { search, status, page }],
    queryFn: () => fetchEventsList({ search, status, page }),
    placeholderData: (previousData) => previousData,
  });

  const publishMutation = useMutation({
    mutationFn: (eventId) => put(`/events/${eventId}/publish`, {}),
    onSuccess: () => {
      toast.success("Estado del evento actualizado.");
      queryClient.invalidateQueries({ queryKey: ["admin-events"] });
    },
    onError: (error) => toast.error(error.message || "No se pudo actualizar el estado."),
  });

  const featuredMutation = useMutation({
    mutationFn: ({ eventId, isFeatured }) => put(`/events/${eventId}/featured`, { isFeatured }),
    onSuccess: () => {
      toast.success("Evento actualizado.");
      queryClient.invalidateQueries({ queryKey: ["admin-events"] });
    },
    onError: (error) => toast.error(error.message || "No se pudo actualizar el destacado."),
  });

  const deleteMutation = useMutation({
    mutationFn: (eventId) => del(`/events/${eventId}`),
    onSuccess: (response) => {
      if (response?.cancelled) {
        toast.success("El evento tenia ordenes pagadas y fue cancelado.");
      } else {
        toast.success("Evento eliminado correctamente.");
      }
      queryClient.invalidateQueries({ queryKey: ["admin-events"] });
    },
    onError: (error) => toast.error(error.message || "No se pudo eliminar el evento."),
  });

  const events = eventsQuery.data?.events || [];

  const columns = useMemo(
    () => [
      {
        key: "imageUrl",
        label: "Flyer",
        width: "92px",
        render: (event) => {
          const imageUrl = buildAssetUrl(event.imageUrl);
          return imageUrl ? (
            <img src={imageUrl} alt={event.name} className="h-16 w-16 rounded-2xl object-cover" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-surface text-xs font-semibold text-textMuted">
              Sin imagen
            </div>
          );
        },
      },
      {
        key: "name",
        label: "Nombre",
        render: (event) => (
          <div>
            <p className="font-semibold text-ink">{event.name}</p>
            <p className="text-xs text-textMuted">{event.slug}</p>
          </div>
        ),
      },
      {
        key: "venue",
        label: "Venue",
        render: (event) => event.venue?.name || event.venueText || "-",
      },
      {
        key: "date",
        label: "Fecha",
        render: (event) => formatDate(event.date),
      },
      {
        key: "status",
        label: "Estado",
        render: (event) => <Badge variant={statusVariant(event.status)}>{statusLabel(event.status)}</Badge>,
      },
      {
        key: "tickets",
        label: "Tickets vendidos/total",
        render: (event) => {
          const sold = (event.ticketTypes || []).reduce((sum, ticketType) => sum + Number(ticketType.sold || 0), 0);
          const total = (event.ticketTypes || []).reduce((sum, ticketType) => sum + Number(ticketType.quantity || 0), 0);
          return `${sold} / ${total}`;
        },
      },
      {
        key: "actions",
        label: "Acciones",
        width: "270px",
        render: (event) => (
          <div className="flex flex-wrap gap-2">
            <Link to={`/admin/eventos/${event.id}/editar`}>
              <Button size="sm" variant="outline" className="gap-2">
                <Pencil className="h-4 w-4" />
                Editar
              </Button>
            </Link>
            <Link to={`/evento/${event.slug}`} target="_blank" rel="noreferrer">
              <Button size="sm" variant="ghost" className="gap-2">
                <Eye className="h-4 w-4" />
                Ver
              </Button>
            </Link>
            <Button
              size="sm"
              variant="ghost"
              className="gap-2"
              onClick={() => setConfirmState({ type: "publish", event })}
            >
              {event.status === "PUBLISHED" ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              {event.status === "PUBLISHED" ? "Despublicar" : "Publicar"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="gap-2"
              onClick={() => featuredMutation.mutate({ eventId: event.id, isFeatured: !event.isFeatured })}
              loading={featuredMutation.isPending}
            >
              {event.isFeatured ? <StarOff className="h-4 w-4" /> : <Star className="h-4 w-4" />}
              {event.isFeatured ? "Quitar destac." : "Featured"}
            </Button>
            <Button size="sm" variant="danger" className="gap-2" onClick={() => setConfirmState({ type: "delete", event })}>
              <Trash2 className="h-4 w-4" />
              Eliminar
            </Button>
          </div>
        ),
      },
    ],
    [featuredMutation],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.28em] text-primary">Panel Admin</p>
          <h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">Gestion de eventos</h1>
        </div>
        <Link to="/admin/eventos/nuevo">
          <Button className="gap-2">
            <Plus className="h-4 w-4" />
            Nuevo evento
          </Button>
        </Link>
      </div>

      {eventsQuery.error ? <AlertBanner error={eventsQuery.error} variant="error" /> : null}

      <Card className="p-5">
        <div className="grid gap-4 lg:grid-cols-[1.6fr_0.8fr_auto]">
          <div className="flex gap-2">
            <Input
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder="Buscar por nombre, venue o descripcion"
            />
            <Button
              variant="outline"
              className="shrink-0 gap-2"
              onClick={() => {
                setSearch(searchDraft.trim());
                setPage(1);
              }}
            >
              <Search className="h-4 w-4" />
              Buscar
            </Button>
          </div>
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            options={[
              { value: "ALL", label: "Todos los estados" },
              { value: "DRAFT", label: "Borrador" },
              { value: "PRESALE", label: "Preventa" },
              { value: "PUBLISHED", label: "Publicado" },
              { value: "CANCELLED", label: "Cancelado" },
            ]}
            placeholder="Estado"
          />
          <Button
            variant="ghost"
            onClick={() => {
              setSearchDraft("");
              setSearch("");
              setStatus("ALL");
              setPage(1);
            }}
          >
            Limpiar
          </Button>
        </div>
      </Card>

      <Table
        columns={columns}
        data={events}
        loading={eventsQuery.isLoading}
        emptyMessage="Aun no hay eventos registrados."
        page={eventsQuery.data?.page || page}
        totalPages={eventsQuery.data?.totalPages || 1}
        onPageChange={setPage}
      />

      <ConfirmDialog
        isOpen={confirmState.type === "publish"}
        title={confirmState.event?.status === "PUBLISHED" ? "Despublicar evento" : "Publicar evento"}
        description={
          confirmState.event?.status === "PUBLISHED"
            ? "El evento dejara de verse en la web publica hasta volver a publicarlo."
            : "¿Publicar este evento? Estara disponible en la web publica si cumple las condiciones del catalogo."
        }
        confirmLabel={confirmState.event?.status === "PUBLISHED" ? "Despublicar" : "Publicar"}
        onClose={() => setConfirmState({ type: null, event: null })}
        onConfirm={() => {
          if (confirmState.event) {
            publishMutation.mutate(confirmState.event.id);
          }
          setConfirmState({ type: null, event: null });
        }}
        loading={publishMutation.isPending}
      />

      <ConfirmDialog
        isOpen={confirmState.type === "delete"}
        title="Eliminar evento"
        description="Si el evento tiene ordenes pagadas, el backend lo cancelara en lugar de eliminarlo. Esta accion puede afectar ventas y reportes."
        confirmLabel="Eliminar o cancelar"
        confirmVariant="danger"
        onClose={() => setConfirmState({ type: null, event: null })}
        onConfirm={() => {
          if (confirmState.event) {
            deleteMutation.mutate(confirmState.event.id);
          }
          setConfirmState({ type: null, event: null });
        }}
        loading={deleteMutation.isPending}
      />
    </div>
  );
}

