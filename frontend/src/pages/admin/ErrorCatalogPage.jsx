import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import Table from "../../components/ui/Table";
import { Textarea } from "../../components/ui/Textarea";
import { get, put } from "../../lib/api";
import { severityMap } from "./utils";

export default function ErrorCatalogPage() {
  const queryClient = useQueryClient();
  const [selectedError, setSelectedError] = useState(null);
  const [userMessage, setUserMessage] = useState("");
  const [userAction, setUserAction] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-error-catalog"],
    queryFn: () => get("/admin/error-catalog"),
  });

  const mutation = useMutation({
    mutationFn: () => put(`/admin/error-catalog/${selectedError.id}`, { userMessage, userAction }),
    onSuccess: () => {
      toast.success("Mensaje de error actualizado");
      setSelectedError(null);
      queryClient.invalidateQueries({ queryKey: ["admin-error-catalog"] });
    },
    onError: (mutationError) => toast.error(mutationError.message || "No se pudo actualizar el catalogo"),
  });

  const columns = useMemo(
    () => [
      {
        key: "code",
        label: "Codigo",
        render: (row) => <span title={row.technicalMessage} className="cursor-help font-semibold text-ink underline decoration-dotted underline-offset-4">{row.code}</span>,
      },
      { key: "module", label: "Modulo" },
      { key: "httpStatus", label: "HTTP" },
      { key: "severity", label: "Severidad", render: (row) => <Badge className={severityMap[row.severity] || "bg-slate-100 text-slate-700"}>{row.severity}</Badge> },
      { key: "userMessage", label: "Mensaje usuario", render: (row) => <span className="text-sm text-ink">{row.userMessage}</span> },
      {
        key: "edit",
        label: "Editar",
        render: (row) => (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSelectedError(row);
              setUserMessage(row.userMessage || "");
              setUserAction(row.userAction || "");
            }}
          >
            Editar
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Panel Admin</p>
        <h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">Catalogo de errores</h1>
      </div>

      {error ? <AlertBanner error={error} /> : null}

      <Table columns={columns} data={data?.data || []} loading={isLoading} emptyMessage="No hay errores configurados." />

      <Modal
        isOpen={Boolean(selectedError)}
        title={`Editar ${selectedError?.code || "error"}`}
        onClose={() => setSelectedError(null)}
        size="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setSelectedError(null)}>Cancelar</Button>
            <Button loading={mutation.isPending} onClick={() => mutation.mutate()}>Guardar</Button>
          </div>
        }
      >
        <div className="space-y-5">
          <div className="rounded-[20px] bg-surface p-4 text-sm text-textMuted">
            <p className="font-semibold text-ink">Mensaje tecnico</p>
            <p className="mt-2 whitespace-pre-wrap">{selectedError?.technicalMessage || "-"}</p>
          </div>
          <Textarea label="Mensaje para el usuario" value={userMessage} onChange={(e) => setUserMessage(e.target.value)} />
          <Input label="Accion sugerida" value={userAction} onChange={(e) => setUserAction(e.target.value)} />
        </div>
      </Modal>
    </div>
  );
}
