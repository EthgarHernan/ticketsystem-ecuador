import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, Banknote, Receipt, Store, TimerReset } from "lucide-react";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import Spinner from "../../components/ui/Spinner";
import { useAuth } from "../../hooks/useAuth";
import { get, post } from "../../lib/api";

function formatMoney(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

export default function CashierHome() {
  const { party } = useAuth();
  const [openingAmount, setOpeningAmount] = useState("");
  const [registerId, setRegisterId] = useState("");

  const shiftQuery = useQuery({
    queryKey: ["cashier-current-shift-home"],
    queryFn: async () => get("/cashier/shifts/current"),
    retry: false,
  });

  const registersQuery = useQuery({
    queryKey: ["cashier-registers"],
    queryFn: async () => get("/cashier/registers"),
    enabled: !party?.employment?.assignedRegisters?.[0],
  });

  const openShiftMutation = useMutation({
    mutationFn: async () => {
      const assignedRegister = party?.employment?.assignedRegisters?.[0] || registerId;
      return post("/cashier/shifts/open", {
        openingAmount: Number(openingAmount || 0),
        registerId: assignedRegister,
      });
    },
    onSuccess: () => {
      toast.success("Turno abierto correctamente.");
      shiftQuery.refetch();
    },
    onError: (error) => toast.error(error.message || "No se pudo abrir el turno."),
  });

  const currentShift = shiftQuery.data?.data || null;
  const assignedRegister = party?.employment?.assignedRegisters?.[0] || "";
  const availableRegisters = useMemo(
    () => (registersQuery.data?.data || []).map((item) => ({ value: item.id, label: item.name })),
    [registersQuery.data],
  );
  const expectedCash = Number(currentShift?.summary?.paidCashTotal || 0) + Number(currentShift?.openingAmount || 0) - Number(currentShift?.summary?.cancelledCashTotal || 0);

  if (shiftQuery.isLoading) {
    return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;
  }

  if (!currentShift) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        {shiftQuery.isError && shiftQuery.error?.status !== 404 ? <AlertBanner error={shiftQuery.error} /> : null}
        <Card className="p-8 md:p-10">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.24em] text-primary">Apertura de turno</p>
          <h1 className="font-heading text-4xl font-extrabold uppercase text-ink">Inicia tu caja</h1>
          <p className="mt-3 text-base leading-7 text-slate-500">Registra el efectivo inicial para comenzar a vender en ventanilla.</p>

          <div className="mt-8 grid gap-5">
            {!assignedRegister ? (
              <Select
                label="Ventanilla"
                value={registerId}
                onChange={(event) => setRegisterId(event.target.value)}
                options={availableRegisters}
                placeholder="Selecciona una ventanilla"
              />
            ) : (
              <div className="rounded-[24px] border border-borderSoft bg-surface p-5 text-sm text-slate-600">
                <p className="font-semibold text-ink">Ventanilla asignada</p>
                <p className="mt-2">{availableRegisters.find((item) => item.value === assignedRegister)?.label || assignedRegister}</p>
              </div>
            )}

            <Input
              label="Efectivo en caja al abrir"
              type="number"
              min="0"
              step="0.01"
              value={openingAmount}
              onChange={(event) => setOpeningAmount(event.target.value)}
              placeholder="0.00"
            />

            <Button
              className="w-full md:w-auto"
              loading={openShiftMutation.isPending}
              onClick={() => openShiftMutation.mutate()}
              disabled={!assignedRegister && !registerId}
            >
              <TimerReset className="h-4 w-4" />
              Abrir turno
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="grid gap-4 md:grid-cols-2">
        <Link to="/cashier/venta">
          <Card className="p-8 transition hover:border-primary hover:shadow-ticket">
            <Banknote className="mb-4 h-10 w-10 text-primary" />
            <h2 className="font-heading text-3xl font-extrabold uppercase text-ink">Nueva venta</h2>
            <p className="mt-3 text-slate-500">Busca un evento, selecciona entradas y confirma el cobro en efectivo.</p>
            <div className="mt-6 inline-flex items-center gap-2 text-sm font-bold uppercase tracking-[0.14em] text-primary">Ir a venta <ArrowRight className="h-4 w-4" /></div>
          </Card>
        </Link>

        <Link to="/cashier/turno">
          <Card className="p-8 transition hover:border-primary hover:shadow-ticket">
            <Receipt className="mb-4 h-10 w-10 text-primary" />
            <h2 className="font-heading text-3xl font-extrabold uppercase text-ink">Mi turno</h2>
            <p className="mt-3 text-slate-500">Consulta tus ventas, el efectivo esperado y gestiona el cierre del turno.</p>
            <div className="mt-6 inline-flex items-center gap-2 text-sm font-bold uppercase tracking-[0.14em] text-primary">Ver turno <ArrowRight className="h-4 w-4" /></div>
          </Card>
        </Link>
      </div>

      <Card className="p-8">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.24em] text-primary">Resumen rapido</p>
        <div className="grid gap-4 md:grid-cols-4">
          <div className="rounded-[24px] bg-surface p-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Apertura</p>
            <p className="mt-3 text-3xl font-black text-ink">{formatMoney(currentShift.openingAmount)}</p>
            <p className="mt-2 text-sm text-slate-500">{new Date(currentShift.openedAt).toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit" })}</p>
          </div>
          <div className="rounded-[24px] bg-surface p-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Ventas del turno</p>
            <p className="mt-3 text-3xl font-black text-ink">{currentShift.summary?.totalOrders || 0}</p>
            <p className="mt-2 text-sm text-slate-500">ordenes registradas</p>
          </div>
          <div className="rounded-[24px] bg-surface p-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Total vendido</p>
            <p className="mt-3 text-3xl font-black text-ink">{formatMoney(Object.values(currentShift.summary?.totalsByMethod || {}).reduce((sum, value) => sum + Number(value || 0), 0))}</p>
            <p className="mt-2 text-sm text-slate-500">todos los metodos</p>
          </div>
          <div className="rounded-[24px] bg-surface p-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Efectivo esperado</p>
            <p className="mt-3 text-3xl font-black text-primary">{formatMoney(expectedCash)}</p>
            <p className="mt-2 text-sm text-slate-500"><Store className="mr-1 inline h-4 w-4" /> {currentShift.register?.name}</p>
          </div>
        </div>
      </Card>
    </div>
  );
}
