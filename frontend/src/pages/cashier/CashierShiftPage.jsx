import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import Input from "../../components/ui/Input";
import Modal from "../../components/ui/Modal";
import Spinner from "../../components/ui/Spinner";
import Textarea from "../../components/ui/Textarea";
import { get, post } from "../../lib/api";

function formatMoney(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

function differenceClass(value) {
  if (value === 0) return "text-emerald-600";
  if (value < 0) return "text-red-600";
  return "text-amber-600";
}

export default function CashierShiftPage() {
  const navigate = useNavigate();
  const [closingAmount, setClosingAmount] = useState("");
  const [observations, setObservations] = useState("");
  const [showConfirm, setShowConfirm] = useState(false);
  const [showReport, setShowReport] = useState(false);

  const shiftQuery = useQuery({
    queryKey: ["cashier-current-shift-page"],
    queryFn: async () => get("/cashier/shifts/current"),
    retry: false,
  });

  const closeShiftMutation = useMutation({
    mutationFn: async () =>
      post("/cashier/shifts/close", {
        closingAmount: Number(closingAmount || 0),
        observations,
        differenceNote: observations || undefined,
      }),
    onSuccess: () => {
      toast.success("Turno cerrado correctamente.");
      navigate("/cashier", { replace: true });
    },
    onError: (error) => toast.error(error.message || "No se pudo cerrar el turno."),
  });

  const shift = shiftQuery.data?.data || null;

  const expectedCash = useMemo(() => {
    if (!shift) return 0;
    return Number(shift.openingAmount || 0) + Number(shift.summary?.paidCashTotal || 0) - Number(shift.summary?.cancelledCashTotal || 0);
  }, [shift]);
  const difference = Number(closingAmount || 0) - expectedCash;

  if (shiftQuery.isLoading) {
    return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;
  }

  if (shiftQuery.isError || !shift) {
    navigate("/cashier", { replace: true });
    return null;
  }

  return (
    <div className="space-y-8">
      <Card className="p-8">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.24em] text-primary">Turno actual</p>
        <div className="grid gap-4 md:grid-cols-4">
          <div className="rounded-[24px] bg-surface p-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Apertura</p>
            <p className="mt-3 text-3xl font-black text-ink">{formatMoney(shift.openingAmount)}</p>
            <p className="mt-2 text-sm text-slate-500">{new Date(shift.openedAt).toLocaleString("es-EC")}</p>
          </div>
          <div className="rounded-[24px] bg-surface p-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Ventas</p>
            <p className="mt-3 text-3xl font-black text-ink">{shift.summary?.totalOrders || 0}</p>
            <p className="mt-2 text-sm text-slate-500">ordenes del turno</p>
          </div>
          <div className="rounded-[24px] bg-surface p-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Total por metodo</p>
            <p className="mt-3 text-3xl font-black text-ink">{formatMoney(Object.values(shift.summary?.totalsByMethod || {}).reduce((sum, value) => sum + Number(value || 0), 0))}</p>
            <p className="mt-2 text-sm text-slate-500">todos los metodos</p>
          </div>
          <div className="rounded-[24px] bg-surface p-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Efectivo esperado</p>
            <p className="mt-3 text-3xl font-black text-primary">{formatMoney(expectedCash)}</p>
            <p className="mt-2 text-sm text-slate-500">apertura + ventas cash</p>
          </div>
        </div>
      </Card>

      <Card className="p-8">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Ventas del turno</p>
            <h2 className="font-heading text-2xl font-extrabold uppercase text-ink">Ultimas ventas</h2>
          </div>
          <Button variant="outline" onClick={() => setShowReport(true)}>Ver reporte</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead>
              <tr className="border-b border-borderSoft text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                <th className="px-3 py-3">Orden</th>
                <th className="px-3 py-3">Cliente</th>
                <th className="px-3 py-3">Metodo</th>
                <th className="px-3 py-3">Estado</th>
                <th className="px-3 py-3">Total</th>
              </tr>
            </thead>
            <tbody>
              {(shift.summary?.orders || []).slice(0, 20).map((order) => (
                <tr key={order.id} className="border-b border-borderSoft/70">
                  <td className="px-3 py-3 font-semibold text-ink">{order.orderNumber}</td>
                  <td className="px-3 py-3 text-slate-600">{order.buyerName}</td>
                  <td className="px-3 py-3 text-slate-600">{order.paymentMethod}</td>
                  <td className="px-3 py-3 text-slate-600">{order.status}</td>
                  <td className="px-3 py-3 font-semibold text-ink">{formatMoney(order.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-8">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.24em] text-primary">Cierre de turno</p>
        <div className="grid gap-5 md:grid-cols-2">
          <Input label="Conteo fisico del efectivo" type="number" step="0.01" value={closingAmount} onChange={(event) => setClosingAmount(event.target.value)} />
          <div className="rounded-[24px] border border-borderSoft bg-surface p-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Diferencia</p>
            <p className={`mt-3 text-4xl font-black ${differenceClass(difference)}`}>{formatMoney(Math.abs(difference))}</p>
            <p className="mt-2 text-sm text-slate-500">{difference === 0 ? "Cuadre perfecto" : difference < 0 ? "Faltante" : "Sobrante"}</p>
          </div>
        </div>

        <div className="mt-5">
          <Textarea label="Observaciones" value={observations} onChange={(event) => setObservations(event.target.value)} helperText="Obligatorio si existe diferencia." />
        </div>

        {closeShiftMutation.isError ? <AlertBanner error={closeShiftMutation.error} className="mt-6" /> : null}

        <div className="mt-6">
          <Button onClick={() => setShowConfirm(true)}>Cerrar turno</Button>
        </div>
      </Card>

      <ConfirmDialog
        isOpen={showConfirm}
        onClose={() => setShowConfirm(false)}
        onConfirm={() => closeShiftMutation.mutate()}
        title="Confirmar cierre de turno"
        description="¿Confirmas el cierre del turno actual?"
        confirmText="Cerrar turno"
        loading={closeShiftMutation.isPending}
      />

      <Modal isOpen={showReport} onClose={() => setShowReport(false)} title="Reporte del turno" size="xl">
        <div className="space-y-4 print:block">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-[20px] bg-surface p-4">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Apertura</p>
              <p className="mt-2 text-2xl font-black text-ink">{formatMoney(shift.openingAmount)}</p>
            </div>
            <div className="rounded-[20px] bg-surface p-4">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Cierre esperado</p>
              <p className="mt-2 text-2xl font-black text-ink">{formatMoney(expectedCash)}</p>
            </div>
            <div className="rounded-[20px] bg-surface p-4">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Diferencia</p>
              <p className={`mt-2 text-2xl font-black ${differenceClass(difference)}`}>{formatMoney(Math.abs(difference))}</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-borderSoft text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                  <th className="px-3 py-3">Orden</th>
                  <th className="px-3 py-3">Cliente</th>
                  <th className="px-3 py-3">Metodo</th>
                  <th className="px-3 py-3">Total</th>
                </tr>
              </thead>
              <tbody>
                {(shift.summary?.orders || []).map((order) => (
                  <tr key={order.id} className="border-b border-borderSoft/70">
                    <td className="px-3 py-3">{order.orderNumber}</td>
                    <td className="px-3 py-3">{order.buyerName}</td>
                    <td className="px-3 py-3">{order.paymentMethod}</td>
                    <td className="px-3 py-3">{formatMoney(order.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end">
            <Button onClick={() => window.print()}>Imprimir</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
