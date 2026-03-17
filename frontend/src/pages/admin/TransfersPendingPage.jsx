import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Expand, Loader2, ShieldAlert, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Modal } from "../../components/ui/Modal";
import Spinner from "../../components/ui/Spinner";
import { Textarea } from "../../components/ui/Textarea";
import { get, post } from "../../lib/api";

function getAssetUrl(url) {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  const clean = url.startsWith("/") ? url : `/${url}`;
  const base = import.meta.env.VITE_BACKEND_PUBLIC_URL || "http://localhost:3001";
  return `${base}${clean}`;
}

function verdictBadge(item) {
  if (item.aiAnalysisStatus === "FAILED") return { label: "AI_FAILED", variant: "neutral" };
  if (item.aiVerdict === "MATCH") return { label: "AI_MATCH", variant: "success" };
  if (item.aiVerdict === "SUSPICIOUS") return { label: "AI_SUSPICIOUS", variant: "danger" };
  if (item.aiConfidence != null && Number(item.aiConfidence) < 0.85) return { label: "LOW_CONFIDENCE", variant: "warning" };
  return { label: item.aiAnalysisStatus || "PENDING", variant: "neutral" };
}

function formatCurrency(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

function compareBoolean(value) {
  return value ? "Si" : "No";
}

function ComparisonRow({ label, declared, extracted, matches }) {
  return (
    <tr className="border-t border-borderSoft text-sm">
      <td className="px-4 py-3 font-medium text-ink">{label}</td>
      <td className="px-4 py-3 text-textMuted">{declared || "-"}</td>
      <td className="px-4 py-3 text-textMuted">{extracted || "-"}</td>
      <td className="px-4 py-3">
        <Badge variant={matches ? "success" : "danger"}>{matches ? "Coincide" : "No coincide"}</Badge>
      </td>
    </tr>
  );
}

export default function TransfersPendingPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState(null);
  const [showImageModal, setShowImageModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [approveDialogOpen, setApproveDialogOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [markAsFraud, setMarkAsFraud] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["transfers-pending"],
    queryFn: () => get("/transfers/pending", { page: 1, limit: 50 }),
    refetchInterval: 30000,
  });

  const items = data?.data || [];

  useEffect(() => {
    if (!items.length) {
      setSelectedId(null);
      return;
    }

    if (!selectedId || !items.some((item) => item.id === selectedId)) {
      setSelectedId(items[0].id);
    }
  }, [items, selectedId]);

  const selectedSummary = useMemo(() => items.find((item) => item.id === selectedId) || null, [items, selectedId]);

  const detailQuery = useQuery({
    queryKey: ["transfer-detail", selectedId],
    queryFn: () => get(`/transfers/${selectedId}`),
    enabled: Boolean(selectedId),
  });

  const detail = detailQuery.data?.data || null;
  const voucherUrl = getAssetUrl(detail?.voucherImageUrl);
  const selectedOrder = detail?.order;
  const selectedParty = selectedOrder?.party;
  const selectedEvent = selectedOrder?.tickets?.[0]?.ticketType?.event;

  const approveMutation = useMutation({
    mutationFn: () => post(`/transfers/${selectedId}/approve`, { note: null }),
    onSuccess: () => {
      toast.success("Transferencia aprobada correctamente");
      setApproveDialogOpen(false);
      setSelectedId(null);
      queryClient.invalidateQueries({ queryKey: ["transfers-pending"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    },
    onError: (mutationError) => {
      toast.error(mutationError.message || "No se pudo aprobar la transferencia");
    },
  });

  const rejectMutation = useMutation({
    mutationFn: () =>
      post(`/transfers/${selectedId}/reject`, {
        reason: rejectReason,
        markAsFraud,
      }),
    onSuccess: () => {
      toast.success("Transferencia rechazada");
      setShowRejectModal(false);
      setRejectReason("");
      setMarkAsFraud(false);
      setSelectedId(null);
      queryClient.invalidateQueries({ queryKey: ["transfers-pending"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    },
    onError: (mutationError) => {
      toast.error(mutationError.message || "No se pudo rechazar la transferencia");
    },
  });

  const isMobileDetail = Boolean(selectedId);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Revision Manual</p>
        <h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">Transferencias Pendientes</h1>
      </div>

      {error ? <AlertBanner error={error} variant="error" /> : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className={`${isMobileDetail ? "hidden lg:block" : "block"} p-0`}>
          <div className="border-b border-borderSoft px-5 py-4">
            <p className="text-sm font-semibold text-ink">Pendientes de revision</p>
          </div>

          <div className="max-h-[70vh] overflow-y-auto">
            {isLoading ? (
              <div className="p-6">
                <Spinner label="Cargando transferencias" />
              </div>
            ) : items.length ? (
              items.map((item) => {
                const badge = verdictBadge(item);
                const partyName = item.order?.party?.displayName || item.order?.buyerName || "Cliente";
                const eventName = item.order?.tickets?.[0]?.ticketType?.event?.name || item.order?.orderNumber;
                const active = item.id === selectedId;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`w-full border-b border-borderSoft px-5 py-4 text-left transition last:border-b-0 ${active ? "bg-primary/6" : "hover:bg-slate-50"}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-ink">{partyName}</p>
                        <p className="mt-1 text-sm text-textMuted">{eventName}</p>
                        <p className="mt-2 text-sm font-medium text-primary">{formatCurrency(item.amount)}</p>
                      </div>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </div>
                    <p className="mt-2 text-xs uppercase tracking-[0.18em] text-textMuted">Esperando desde {new Date(item.createdAt).toLocaleString("es-EC")}</p>
                  </button>
                );
              })
            ) : (
              <div className="px-5 py-12 text-center text-sm text-textMuted">No hay transferencias pendientes.</div>
            )}
          </div>
        </Card>

        <div className={`${isMobileDetail ? "block" : "hidden lg:block"} lg:col-span-2`}>
          <Card className="min-h-[70vh] p-6">
            {!selectedId ? (
              <div className="flex h-full min-h-[60vh] items-center justify-center text-center text-textMuted">
                Selecciona una transferencia para ver su detalle.
              </div>
            ) : detailQuery.isLoading ? (
              <div className="flex min-h-[60vh] items-center justify-center">
                <Spinner label="Cargando detalle" />
              </div>
            ) : detail ? (
              <div className="space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.22em] text-primary">Orden {selectedOrder?.orderNumber}</p>
                    <h2 className="mt-2 font-heading text-2xl font-extrabold uppercase text-ink">{selectedEvent?.name || "Transferencia"}</h2>
                    <p className="mt-2 text-sm text-textMuted">{selectedParty?.displayName || selectedOrder?.buyerName} · {formatCurrency(detail.amount)}</p>
                  </div>
                  <Button variant="ghost" className="lg:hidden" onClick={() => setSelectedId(null)}>
                    <ArrowLeft className="h-4 w-4" />
                    Volver
                  </Button>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <Card className="p-5">
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-textMuted">Datos de la orden</p>
                    <div className="mt-4 space-y-2 text-sm text-ink">
                      <p><span className="font-semibold">Cliente:</span> {selectedParty?.displayName || selectedOrder?.buyerName}</p>
                      <p><span className="font-semibold">Email:</span> {selectedParty?.email || selectedOrder?.buyerEmail || "-"}</p>
                      <p><span className="font-semibold">Evento:</span> {selectedEvent?.name || "-"}</p>
                      <p><span className="font-semibold">Total:</span> {formatCurrency(selectedOrder?.total)}</p>
                    </div>
                  </Card>

                  <Card className="p-5">
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-textMuted">Datos declarados</p>
                    <div className="mt-4 space-y-2 text-sm text-ink">
                      <p><span className="font-semibold">Banco:</span> {detail.bankName}</p>
                      <p><span className="font-semibold">Referencia:</span> {detail.referenceNumber}</p>
                      <p><span className="font-semibold">Monto:</span> {formatCurrency(detail.amount)}</p>
                      <p><span className="font-semibold">Fecha:</span> {new Date(detail.transferDate).toLocaleString("es-EC")}</p>
                    </div>
                  </Card>
                </div>

                <Card className="p-5">
                  <div className="mb-4 flex items-center justify-between gap-4">
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-textMuted">Comprobante</p>
                    {voucherUrl ? (
                      <Button variant="outline" onClick={() => setShowImageModal(true)}>
                        <Expand className="h-4 w-4" />
                        Ampliar
                      </Button>
                    ) : null}
                  </div>

                  {voucherUrl ? (
                    <button type="button" className="w-full rounded-[20px] border border-borderSoft bg-surface p-4" onClick={() => setShowImageModal(true)}>
                      <img src={voucherUrl} alt="Comprobante de transferencia" className="max-h-96 w-full object-contain" />
                    </button>
                  ) : (
                    <p className="text-sm text-textMuted">No hay imagen disponible para este comprobante.</p>
                  )}
                </Card>

                <Card className="p-5">
                  <div className="mb-4 flex items-center justify-between gap-4">
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-textMuted">Analisis IA</p>
                    <Badge variant={verdictBadge(detail).variant}>{verdictBadge(detail).label}</Badge>
                  </div>

                  {detail.aiAnalysisStatus === "FAILED" ? (
                    <AlertBanner
                      variant="warning"
                      title="Analisis automatico no disponible"
                      message="Analisis automatico no disponible — revisar manualmente"
                      showCode={false}
                    />
                  ) : null}

                  {["PENDING", "PROCESSING"].includes(detail.aiAnalysisStatus) ? (
                    <div className="py-6">
                      <Spinner label="Analizando comprobante..." />
                    </div>
                  ) : null}

                  {detail.aiAnalysisStatus === "DONE" ? (
                    <div className="space-y-5">
                      <div className="overflow-hidden rounded-[20px] border border-borderSoft">
                        <table className="min-w-full text-left">
                          <thead className="bg-surface text-xs font-bold uppercase tracking-[0.18em] text-textMuted">
                            <tr>
                              <th className="px-4 py-3">Campo</th>
                              <th className="px-4 py-3">Declarado</th>
                              <th className="px-4 py-3">Extraido IA</th>
                              <th className="px-4 py-3">Coincide?</th>
                            </tr>
                          </thead>
                          <tbody>
                            <ComparisonRow
                              label="Ref"
                              declared={detail.referenceNumber}
                              extracted={detail.aiExtractedData?.referenceFound}
                              matches={compareBoolean(detail.aiExtractedData?.referenceMatches) === "Si"}
                            />
                            <ComparisonRow
                              label="Monto"
                              declared={formatCurrency(detail.amount)}
                              extracted={detail.aiExtractedData?.amountFound != null ? formatCurrency(detail.aiExtractedData.amountFound) : "-"}
                              matches={compareBoolean(detail.aiExtractedData?.amountMatches) === "Si"}
                            />
                            <ComparisonRow
                              label="Fecha"
                              declared={new Date(detail.transferDate).toLocaleDateString("es-EC")}
                              extracted={detail.aiExtractedData?.dateFound}
                              matches={compareBoolean(detail.aiExtractedData?.dateMatches) === "Si"}
                            />
                          </tbody>
                        </table>
                      </div>

                      {detail.aiNotes ? <p className="text-sm italic text-textMuted">{detail.aiNotes}</p> : null}
                    </div>
                  ) : null}
                </Card>

                <Card className="p-5">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-textMuted">Banderas automaticas</p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    {detail.isDuplicateRef ? <Badge variant="danger">Referencia duplicada</Badge> : null}
                    {detail.isPreviousDate ? <Badge variant="warning">Fecha anterior a la orden</Badge> : null}
                    {detail.amountMatches === false ? <Badge variant="danger">Monto no coincide</Badge> : null}
                    {!detail.isDuplicateRef && !detail.isPreviousDate && detail.amountMatches !== false ? (
                      <Badge variant="success">Sin alertas automaticas</Badge>
                    ) : null}
                  </div>
                </Card>

                <div className="flex flex-wrap gap-3">
                  <Button onClick={() => setApproveDialogOpen(true)} loading={approveMutation.isPending}>
                    <Check className="h-4 w-4" />
                    Aprobar
                  </Button>
                  <Button variant="danger" onClick={() => setShowRejectModal(true)}>
                    <X className="h-4 w-4" />
                    Rechazar
                  </Button>
                  {selectedOrder?.id ? <Button variant="outline">Ver orden completa</Button> : null}
                </div>
              </div>
            ) : (
              <div className="flex min-h-[60vh] items-center justify-center text-center text-textMuted">
                No se pudo cargar el detalle de la transferencia.
              </div>
            )}
          </Card>
        </div>
      </div>

      <ConfirmDialog
        isOpen={approveDialogOpen}
        title="Aprobar transferencia"
        description={`¿Confirmas que recibiste ${formatCurrency(detail?.amount)} de ${selectedParty?.displayName || selectedOrder?.buyerName || "este cliente"}?`}
        confirmLabel="Si, aprobar"
        confirmVariant="primary"
        loading={approveMutation.isPending}
        onConfirm={() => approveMutation.mutate()}
        onClose={() => setApproveDialogOpen(false)}
      />

      <Modal
        isOpen={showRejectModal}
        title="Rechazar transferencia"
        onClose={() => setShowRejectModal(false)}
        size="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setShowRejectModal(false)}>Cancelar</Button>
            <Button
              variant="danger"
              loading={rejectMutation.isPending}
              onClick={() => {
                if (!rejectReason.trim()) {
                  toast.error("Debes ingresar un motivo de rechazo");
                  return;
                }
                rejectMutation.mutate();
              }}
            >
              Confirmar rechazo
            </Button>
          </div>
        }
      >
        <div className="space-y-5">
          <Textarea
            label="Motivo del rechazo"
            value={rejectReason}
            onChange={(event) => setRejectReason(event.target.value)}
            placeholder="Explica por que se rechaza el comprobante"
          />

          <label className="flex items-start gap-3 rounded-2xl border border-borderSoft px-4 py-4 text-sm text-ink">
            <input type="checkbox" checked={markAsFraud} onChange={(event) => setMarkAsFraud(event.target.checked)} className="mt-1" />
            <span>Marcar como fraude</span>
          </label>

          {markAsFraud ? (
            <AlertBanner
              variant="error"
              title="Bloqueo del cliente"
              message="Esta accion puede generar un flag de fraude y restringir futuras validaciones de transferencia para este cliente."
              icon={ShieldAlert}
              showCode={false}
            />
          ) : null}
        </div>
      </Modal>

      <Modal isOpen={showImageModal} title="Comprobante ampliado" onClose={() => setShowImageModal(false)} size="xl">
        {voucherUrl ? <img src={voucherUrl} alt="Comprobante ampliado" className="max-h-[80vh] w-full object-contain" /> : null}
      </Modal>
    </div>
  );
}
