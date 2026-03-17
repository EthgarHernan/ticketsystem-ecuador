import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Pencil, Plus, Power } from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import Table from "../../components/ui/Table";
import { get, post, put } from "../../lib/api";
import { formatDateTime, roleBadgeMap } from "./utils";

function StatusBadge({ status }) {
  const className = status === "ACTIVE" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-700";
  const label = status === "ACTIVE" ? "Activo" : status || "-";
  return <Badge className={className}>{label}</Badge>;
}

export default function UsersListPage() {
  const queryClient = useQueryClient();
  const [selectedUser, setSelectedUser] = useState(null);
  const [actionType, setActionType] = useState(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => get("/admin/users", { page: 1 }),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (id) => put(`/admin/users/${id}/toggle-status`, {}),
    onSuccess: () => {
      toast.success("Estado actualizado correctamente");
      setSelectedUser(null);
      setActionType(null);
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (mutationError) => toast.error(mutationError.message || "No se pudo actualizar el estado"),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: (id) => post(`/admin/users/${id}/reset-password`, {}),
    onSuccess: () => {
      toast.success("Contrasena temporal enviada al empleado");
      setSelectedUser(null);
      setActionType(null);
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (mutationError) => toast.error(mutationError.message || "No se pudo resetear la contrasena"),
  });

  const columns = useMemo(
    () => [
      {
        key: "displayName",
        label: "Usuario",
        render: (row) => (
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 font-heading text-lg font-bold text-primary">
              {(row.displayName || row.email || "U").slice(0, 1).toUpperCase()}
            </div>
            <div>
              <p className="font-semibold text-ink">{row.displayName || "Sin nombre"}</p>
              <p className="text-sm text-textMuted">{row.email || "-"}</p>
            </div>
          </div>
        ),
      },
      {
        key: "roles",
        label: "Roles",
        render: (row) => (
          <div className="flex flex-wrap gap-2">
            {(row.roles || []).map((role) => (
              <Badge key={role} className={roleBadgeMap[role] || "bg-slate-100 text-slate-700"}>{role}</Badge>
            ))}
          </div>
        ),
      },
      { key: "lastLoginAt", label: "Ultimo login", render: (row) => <span className="text-sm text-textMuted">{formatDateTime(row.lastLoginAt)}</span> },
      { key: "status", label: "Estado", render: (row) => <StatusBadge status={row.status} /> },
      {
        key: "actions",
        label: "Acciones",
        render: (row) => (
          <div className="flex flex-wrap gap-2">
            <Link to={`/admin/usuarios/${row.id}/editar`}>
              <Button variant="outline" size="sm"><Pencil className="h-4 w-4" />Editar</Button>
            </Link>
            <Button variant="outline" size="sm" onClick={() => { setSelectedUser(row); setActionType("reset"); }}>
              <KeyRound className="h-4 w-4" />Reset password
            </Button>
            <Button variant={row.status === "ACTIVE" ? "ghost" : "primary"} size="sm" onClick={() => { setSelectedUser(row); setActionType("toggle"); }}>
              <Power className="h-4 w-4" />{row.status === "ACTIVE" ? "Desactivar" : "Activar"}
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Panel Admin</p>
          <h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">Usuarios</h1>
        </div>
        <Link to="/admin/usuarios/nuevo">
          <Button><Plus className="h-4 w-4" />Nuevo usuario</Button>
        </Link>
      </div>

      {error ? <AlertBanner error={error} /> : null}

      <Table columns={columns} data={data?.data || []} loading={isLoading} emptyMessage="No hay empleados registrados." />

      <ConfirmDialog
        isOpen={Boolean(selectedUser && actionType === "toggle")}
        title={selectedUser?.status === "ACTIVE" ? "Desactivar usuario" : "Activar usuario"}
        description={selectedUser?.status === "ACTIVE" ? "El usuario no podra ingresar hasta reactivarlo." : "El usuario volvera a tener acceso al sistema."}
        confirmLabel={selectedUser?.status === "ACTIVE" ? "Desactivar" : "Activar"}
        confirmVariant={selectedUser?.status === "ACTIVE" ? "danger" : "primary"}
        loading={toggleStatusMutation.isPending}
        onConfirm={() => selectedUser && toggleStatusMutation.mutate(selectedUser.id)}
        onClose={() => { setSelectedUser(null); setActionType(null); }}
      />

      <ConfirmDialog
        isOpen={Boolean(selectedUser && actionType === "reset")}
        title="Resetear contrasena"
        description="Se generara una contrasena temporal y se enviara al correo del empleado."
        confirmLabel="Enviar contrasena"
        confirmVariant="primary"
        loading={resetPasswordMutation.isPending}
        onConfirm={() => selectedUser && resetPasswordMutation.mutate(selectedUser.id)}
        onClose={() => { setSelectedUser(null); setActionType(null); }}
      />
    </div>
  );
}
