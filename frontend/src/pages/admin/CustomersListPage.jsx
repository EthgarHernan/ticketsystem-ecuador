import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Trash2, Users } from "lucide-react";
import toast from "react-hot-toast";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import Table from "../../components/ui/Table";
import { get, post } from "../../lib/api";
import { formatCurrency, formatDate } from "./utils";

const PAGE_SIZE = 20;

function StatusBadge({ status }) {
  const map = {
    ACTIVE: "bg-emerald-100 text-emerald-700",
    INACTIVE: "bg-slate-100 text-slate-700",
    ANONYMIZED: "bg-red-100 text-red-700",
    DELETION_REQUESTED: "bg-amber-100 text-amber-800",
  };
  const labels = {
    ACTIVE: "Activo",
    INACTIVE: "Inactivo",
    ANONYMIZED: "Anonimizado",
    DELETION_REQUESTED: "Borrado solicitado",
  };
  return (
    <Badge className={map[status] || "bg-slate-100 text-slate-700"}>
      {labels[status] || status || "-"}
    </Badge>
  );
}

export default function CustomersListPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-customers"],
    queryFn: () => get("/admin/customers"),
  });

  const deleteDataMutation = useMutation({
    mutationFn: (id) => post(`/admin/customers/${id}/delete-data`, {}),
    onSuccess: () => {
      toast.success("Datos del cliente anonimizados correctamente.");
      setSelectedCustomer(null);
      queryClient.invalidateQueries({ queryKey: ["admin-customers"] });
    },
    onError: (mutationError) =>
      toast.error(mutationError.message || "No se pudo anonimizar el cliente"),
  });

  const allCustomers = data?.data || [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allCustomers;
    return allCustomers.filter(
      (c) =>
        (c.displayName || "").toLowerCase().includes(q) ||
        (c.email || "").toLowerCase().includes(q),
    );
  }, [allCustomers, search]);

  const totalPages = Math.max(Math.ceil(filtered.length / PAGE_SIZE), 1);
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function handleSearch(e) {
    setSearch(e.target.value);
    setPage(1);
  }

  const columns = useMemo(
    () => [
      {
        key: "displayName",
        label: "Cliente",
        render: (row) => (
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 font-heading text-lg font-bold text-primary">
              {(row.displayName || row.email || "C").slice(0, 1).toUpperCase()}
            </div>
            <div>
              <p className="font-semibold text-ink">{row.displayName || "Sin nombre"}</p>
              <p className="text-sm text-textMuted">{row.email || "-"}</p>
            </div>
          </div>
        ),
      },
      {
        key: "idNumber",
        label: "Identificacion",
        render: (row) => (
          <div>
            <p className="text-sm text-ink">{row.person?.idNumber || "-"}</p>
            <p className="text-xs text-textMuted">{row.person?.idType || ""}</p>
          </div>
        ),
      },
      {
        key: "phone",
        label: "Telefono",
        render: (row) => <span className="text-sm text-ink">{row.phone || "-"}</span>,
      },
      {
        key: "totalOrders",
        label: "Ordenes",
        render: (row) => (
          <span className="text-sm font-medium text-ink">{row.totalOrders ?? "-"}</span>
        ),
      },
      {
        key: "totalSpent",
        label: "Total gastado",
        render: (row) =>
          row.totalSpent != null ? (
            <span className="text-sm font-medium text-ink">{formatCurrency(row.totalSpent)}</span>
          ) : (
            <span className="text-sm text-textMuted">-</span>
          ),
      },
      {
        key: "createdAt",
        label: "Registro",
        render: (row) => (
          <span className="text-sm text-textMuted">{formatDate(row.createdAt)}</span>
        ),
      },
      {
        key: "status",
        label: "Estado",
        render: (row) => <StatusBadge status={row.status} />,
      },
      {
        key: "actions",
        label: "Acciones",
        render: (row) =>
          row.status !== "ANONYMIZED" ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedCustomer(row)}
            >
              <Trash2 className="h-4 w-4" />
              Anonimizar
            </Button>
          ) : null,
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Panel Admin</p>
          <h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">Clientes</h1>
        </div>
        {!isLoading && data ? (
          <div className="flex items-center gap-2 rounded-full bg-surface px-4 py-2">
            <Users className="h-4 w-4 text-textMuted" />
            <span className="text-sm font-medium text-ink">{data.total} registrados</span>
          </div>
        ) : null}
      </div>

      <div className="relative">
        <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-textMuted" />
        <input
          type="text"
          placeholder="Buscar por nombre o email..."
          value={search}
          onChange={handleSearch}
          className="w-full rounded-[24px] border border-borderSoft bg-white py-3 pl-11 pr-4 text-sm text-ink placeholder:text-textMuted focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
      </div>

      {error ? <AlertBanner error={error} /> : null}

      <Table
        columns={columns}
        data={paginated}
        loading={isLoading}
        emptyMessage={
          search ? "No se encontraron clientes con ese criterio." : "No hay clientes registrados."
        }
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
      />

      <ConfirmDialog
        isOpen={Boolean(selectedCustomer)}
        title="Anonimizar datos del cliente"
        description={`Se eliminaran permanentemente los datos personales de "${selectedCustomer?.displayName || "este cliente"}". Esta accion no se puede deshacer.`}
        confirmLabel="Anonimizar"
        confirmVariant="danger"
        loading={deleteDataMutation.isPending}
        onConfirm={() => selectedCustomer && deleteDataMutation.mutate(selectedCustomer.id)}
        onClose={() => setSelectedCustomer(null)}
      />
    </div>
  );
}
