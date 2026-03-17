import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarDays, CheckCircle2, CreditCard, Landmark, MapPin, QrCode, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import FileUpload from "../../components/ui/FileUpload";
import Input from "../../components/ui/Input";
import Modal from "../../components/ui/Modal";
import Select from "../../components/ui/Select";
import Spinner from "../../components/ui/Spinner";
import { useAuth } from "../../hooks/useAuth";
import { get, post, postForm } from "../../lib/api";

const paymentMethodLabels = {
  PAYPHONE_CARD: "Payphone tarjeta",
  PAYPHONE_WALLET: "Payphone wallet",
  DATAFAST_WEB: "Datafast web",
  DEUNA_QR: "Deuna QR",
  TRANSFER: "Transferencia bancaria",
};

const idTypeOptions = [
  { value: "CEDULA", label: "Cedula" },
  { value: "PASSPORT", label: "Pasaporte" },
  { value: "RUC_NATURAL", label: "RUC persona natural" },
];

function formatMoney(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

function getAvailableMethods(order) {
  const config = order?.event?.paymentConfig || {};
  const methods = [];

  if (config.allowCard) {
    methods.push("PAYPHONE_CARD", "PAYPHONE_WALLET", "DATAFAST_WEB", "DEUNA_QR");
  }
  if (config.allowTransfer || order?.paymentMethod === "TRANSFER" || order?.status === "AWAITING_TRANSFER") {
    methods.push("TRANSFER");
  }

  return [...new Set(methods)].filter((method) => method !== "CASH");
}

function getPaymentActionLabel(method) {
  if (method === "PAYPHONE_CARD" || method === "PAYPHONE_WALLET") {
    return "Pagar con Payphone";
  }
  if (method === "DATAFAST_WEB") {
    return "Pagar con Datafast";
  }
  if (method === "DEUNA_QR") {
    return "Generar QR de pago";
  }
  return "Continuar";
}

function getTransferStatusLabel(status) {
  if (!status) {
    return "Sin revision";
  }

  return String(status).replaceAll("_", " ");
}

export default function CheckoutPage() {
  const { orderNumber } = useParams();
  const navigate = useNavigate();
  const { party } = useAuth();
  const [selectedMethod, setSelectedMethod] = useState("TRANSFER");
  const [buyer, setBuyer] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    idType: "CEDULA",
    idNumber: "",
  });
  const [wantsInvoice, setWantsInvoice] = useState(false);
  const [invoiceData, setInvoiceData] = useState({ businessName: "", businessId: "", address: "" });
  const [voucher, setVoucher] = useState(null);
  const [transferFields, setTransferFields] = useState({ referenceNumber: "", bankName: "", amount: "", transferDate: new Date().toISOString().slice(0, 10) });
  const [sandboxGateway, setSandboxGateway] = useState(null);
  const [showQrModal, setShowQrModal] = useState(false);
  const [deunaSession, setDeunaSession] = useState(null);
  const [qrExpired, setQrExpired] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(null);

  const orderQuery = useQuery({
    queryKey: ["public-checkout-order", orderNumber],
    queryFn: async () => get(`/orders/${orderNumber}`),
    retry: false,
  });

  const order = orderQuery.data?.data;
  const tickets = order?.tickets || [];
  const event = order?.event;
  const availableMethods = useMemo(() => getAvailableMethods(order), [order]);

  useEffect(() => {
    if (!order) {
      return;
    }

    setSelectedMethod((current) => {
      if (availableMethods.includes(current)) {
        return current;
      }

      if (availableMethods.includes(order.paymentMethod)) {
        return order.paymentMethod;
      }

      return availableMethods[0] || "TRANSFER";
    });
  }, [order, availableMethods]);

  useEffect(() => {
    if (!party && !order) {
      return;
    }

    const nameParts = String(party?.displayName || order?.buyerName || "").split(" ");
    setBuyer((current) => ({
      ...current,
      firstName: current.firstName || nameParts[0] || "",
      lastName: current.lastName || nameParts.slice(1).join(" ") || "",
      email: current.email || party?.email || order?.buyerEmail || "",
      phone: current.phone || party?.phone || order?.buyerPhone || "",
      idNumber: current.idNumber || order?.buyerIdNumber || "",
    }));
    setTransferFields((current) => ({
      ...current,
      bankName: current.bankName || order?.bankDetails?.bankName || "",
      amount: current.amount || Number(order?.total || 0).toFixed(2),
    }));
  }, [party, order]);

  useEffect(() => {
    if (!showQrModal || !deunaSession?.expiresAt) {
      setSecondsLeft(null);
      setQrExpired(false);
      return undefined;
    }

    const tick = () => {
      const seconds = Math.max(0, Math.ceil((new Date(deunaSession.expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(seconds);
      setQrExpired(seconds <= 0);
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [showQrModal, deunaSession]);

  const paymentStatusQuery = useQuery({
    queryKey: ["checkout-payment-status", order?.id, deunaSession?.sessionId],
    queryFn: async () => get(`/payments/status/${order.id}`),
    enabled: Boolean(showQrModal && deunaSession?.sessionId && order?.id),
    refetchInterval: showQrModal && deunaSession?.sessionId ? 3000 : false,
  });

  useEffect(() => {
    if (paymentStatusQuery.data?.orderStatus === "PAID") {
      toast.success("Pago confirmado correctamente.");
      setShowQrModal(false);
      navigate(`/confirmacion/${orderNumber}`);
    }
  }, [navigate, orderNumber, paymentStatusQuery.data?.orderStatus]);

  const submitTransferMutation = useMutation({
    mutationFn: async () => {
      if (!voucher) {
        throw { message: "Adjunta el comprobante para continuar." };
      }

      const formData = new FormData();
      formData.append("voucher", voucher);
      formData.append(
        "voucherData",
        JSON.stringify({
          referenceNumber: transferFields.referenceNumber,
          bankName: transferFields.bankName,
          amount: Number(transferFields.amount || 0),
          transferDate: transferFields.transferDate,
        }),
      );

      return postForm(`/orders/${orderNumber}/transfer-voucher`, formData);
    },
    onSuccess: () => {
      toast.success("Tu comprobante fue recibido. Te notificaremos cuando sea validado.");
      navigate(`/orden/${orderNumber}`);
    },
    onError: (error) => toast.error(error.message || "No se pudo subir el comprobante."),
  });

  const initiateGatewayMutation = useMutation({
    mutationFn: async (method) => {
      if (method === "PAYPHONE_CARD" || method === "PAYPHONE_WALLET") {
        return post("/payments/payphone/initiate", {
          orderNumber,
          paymentMethod: method,
        });
      }

      if (method === "DATAFAST_WEB") {
        return post("/payments/datafast/initiate", { orderNumber });
      }

      if (method === "DEUNA_QR") {
        return post("/payments/deuna/initiate", { orderNumber });
      }

      throw { message: "Metodo de pago no soportado en checkout." };
    },
    onSuccess: (response, method) => {
      if (method === "PAYPHONE_CARD" || method === "PAYPHONE_WALLET") {
        if (response.sandbox) {
          setSandboxGateway({ provider: "payphone", method, ...response });
          return;
        }

        if (response.paymentUrl) {
          window.location.href = response.paymentUrl;
          return;
        }
      }

      if (method === "DATAFAST_WEB") {
        if (response.sandbox) {
          setSandboxGateway({ provider: "datafast", method, ...response });
          return;
        }

        if (response.scriptUrl) {
          const existing = document.querySelector('script[data-provider="datafast-checkout"]');
          if (existing) {
            existing.remove();
          }

          const script = document.createElement("script");
          script.src = response.scriptUrl;
          script.async = true;
          script.dataset.provider = "datafast-checkout";
          document.body.appendChild(script);
          toast.success("Widget de Datafast cargado.");
          return;
        }
      }

      if (method === "DEUNA_QR") {
        setDeunaSession(response);
        setShowQrModal(true);
        return;
      }

      toast.error("No pudimos iniciar la pasarela seleccionada.");
    },
    onError: (error) => {
      toast.error(error.message || "No se pudo iniciar el proceso de pago.");
    },
  });

  const simulateGatewayMutation = useMutation({
    mutationFn: async ({ provider, payload, signature }) => post(`/payments/${provider}/confirm`, payload, {
      headers: {
        "x-sandbox-signature": signature,
        "Content-Type": "application/json",
      },
    }),
    onSuccess: (_response, variables) => {
      toast.success("Pago sandbox confirmado.");
      setSandboxGateway(null);
      if (variables.provider === "deuna") {
        setShowQrModal(false);
      }
      navigate(`/confirmacion/${orderNumber}`);
    },
    onError: (error) => {
      toast.error(error.message || "No se pudo simular el pago sandbox.");
    },
  });

  function handleGatewayAction() {
    initiateGatewayMutation.mutate(selectedMethod);
  }

  function handleSandboxSimulation() {
    if (!order?.id || !sandboxGateway) {
      return;
    }

    if (sandboxGateway.provider === "payphone") {
      simulateGatewayMutation.mutate({
        provider: "payphone",
        signature: "payphone-sandbox",
        payload: {
          clientTransactionId: order.id,
          transactionStatus: "Approved",
          transactionId: sandboxGateway.transactionId || `sandbox-${order.id}`,
        },
      });
      return;
    }

    if (sandboxGateway.provider === "datafast") {
      simulateGatewayMutation.mutate({
        provider: "datafast",
        signature: "datafast-sandbox",
        payload: {
          orderId: order.id,
          success: true,
          status: "PAID",
          resultCode: "000.100.110",
          transactionId: sandboxGateway.checkoutId || `sandbox-${order.id}`,
        },
      });
    }
  }

  function handleDeunaSandboxSimulation() {
    if (!order?.id || !deunaSession?.sessionId) {
      return;
    }

    simulateGatewayMutation.mutate({
      provider: "deuna",
      signature: "deuna-sandbox",
      payload: {
        sessionId: deunaSession.sessionId,
        paid: true,
        status: "PAID",
        transactionId: `sandbox-${order.id}`,
      },
    });
  }

  if (orderNumber && !String(orderNumber).startsWith("ORD-")) {
    return <Navigate to={`/evento/${orderNumber}`} replace />;
  }

  if (orderQuery.isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-surface">
        <Spinner size="lg" />
      </div>
    );
  }

  if (orderQuery.isError || !order) {
    return (
      <div className="page-shell py-16">
        <AlertBanner error={orderQuery.error} title="No pudimos cargar tu pedido" />
      </div>
    );
  }

  return (
    <div className="bg-surface py-12 md:py-16">
      <div className="page-shell grid gap-8 xl:grid-cols-[1.05fr_0.95fr]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="grid gap-4 p-4 md:grid-cols-[180px_1fr] md:p-6">
              <img src={event?.imageUrl} alt={event?.name} className="h-40 w-full rounded-[22px] object-cover" />
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Paso 1 - Pedido reservado</p>
                <h1 className="font-heading text-3xl font-extrabold uppercase text-ink">{event?.name}</h1>
                <p className="flex items-center gap-2 text-sm text-slate-500"><CalendarDays size={16} /> {event?.date ? new Date(event.date).toLocaleDateString("es-EC") : "Por confirmar"}</p>
                <p className="flex items-center gap-2 text-sm text-slate-500"><MapPin size={16} /> {event?.venue || "Venue por confirmar"}</p>
                <Badge variant={order.status === "PAID" ? "success" : order.status === "AWAITING_TRANSFER" ? "info" : "warning"}>{String(order.status).replaceAll("_", " ")}</Badge>
              </div>
            </div>
          </Card>

          <Card className="p-8">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.32em] text-primary">Paso 2 - Datos del comprador</p>
            <h2 className="font-heading text-3xl font-extrabold uppercase text-ink">Confirma tus datos</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <Input label="Nombre" value={buyer.firstName} onChange={(event) => setBuyer((current) => ({ ...current, firstName: event.target.value }))} />
              <Input label="Apellido" value={buyer.lastName} onChange={(event) => setBuyer((current) => ({ ...current, lastName: event.target.value }))} />
              <Input label="Correo electronico" type="email" value={buyer.email} onChange={(event) => setBuyer((current) => ({ ...current, email: event.target.value }))} className="md:col-span-2" />
              <Input label="Telefono" value={buyer.phone} onChange={(event) => setBuyer((current) => ({ ...current, phone: event.target.value }))} />
              <Select label="Tipo de identificacion" options={idTypeOptions} value={buyer.idType} onChange={(event) => setBuyer((current) => ({ ...current, idType: event.target.value }))} />
              <Input label="Numero de identificacion" value={buyer.idNumber} onChange={(event) => setBuyer((current) => ({ ...current, idNumber: event.target.value }))} className="md:col-span-2" />
            </div>

            <label className="mt-6 flex items-center gap-3 text-sm text-slate-600">
              <input type="checkbox" checked={wantsInvoice} onChange={(event) => setWantsInvoice(event.target.checked)} />
              Quiero factura
            </label>

            {wantsInvoice ? (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <Input label="Razon social / nombre" value={invoiceData.businessName} onChange={(event) => setInvoiceData((current) => ({ ...current, businessName: event.target.value }))} />
                <Input label="RUC / documento" value={invoiceData.businessId} onChange={(event) => setInvoiceData((current) => ({ ...current, businessId: event.target.value }))} />
                <Input label="Direccion" value={invoiceData.address} onChange={(event) => setInvoiceData((current) => ({ ...current, address: event.target.value }))} className="md:col-span-2" />
              </div>
            ) : null}
          </Card>

          <Card className="p-8">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.32em] text-primary">Paso 3 - Metodo de pago</p>
            <h2 className="font-heading text-3xl font-extrabold uppercase text-ink">Elige como quieres pagar</h2>
            <div className="mt-6 space-y-4">
              {availableMethods.map((method) => (
                <label key={method} className={`block rounded-[22px] border p-5 ${selectedMethod === method ? "border-primary bg-primary/5" : "border-borderSoft bg-white"}`}>
                  <div className="flex items-center gap-3">
                    <input type="radio" checked={selectedMethod === method} onChange={() => setSelectedMethod(method)} />
                    {method === "TRANSFER" ? <Landmark className="text-primary" /> : method === "DEUNA_QR" ? <QrCode className="text-primary" /> : <CreditCard className="text-primary" />}
                    <span className="font-semibold text-ink">{paymentMethodLabels[method]}</span>
                  </div>
                </label>
              ))}
            </div>

            {selectedMethod === "TRANSFER" ? (
              <div className="mt-6 space-y-5 rounded-[24px] border border-borderSoft bg-white p-5">
                <div className="grid gap-3 text-sm text-slate-600 md:grid-cols-2">
                  <p><strong>Banco:</strong> {order.bankDetails?.bankName}</p>
                  <p><strong>Cuenta:</strong> {order.bankDetails?.accountNumber}</p>
                  <p><strong>Tipo:</strong> {order.bankDetails?.accountType}</p>
                  <p><strong>RUC:</strong> {order.bankDetails?.ruc}</p>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <Input label="Numero de comprobante" value={transferFields.referenceNumber} onChange={(event) => setTransferFields((current) => ({ ...current, referenceNumber: event.target.value }))} />
                  <Input label="Banco emisor" value={transferFields.bankName} onChange={(event) => setTransferFields((current) => ({ ...current, bankName: event.target.value }))} />
                  <Input label="Monto transferido" type="number" step="0.01" value={transferFields.amount} onChange={(event) => setTransferFields((current) => ({ ...current, amount: event.target.value }))} />
                  <Input label="Fecha de transferencia" type="date" value={transferFields.transferDate} onChange={(event) => setTransferFields((current) => ({ ...current, transferDate: event.target.value }))} />
                </div>

                <FileUpload
                  label="Sube tu comprobante"
                  mode="document"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  value={voucher}
                  onChange={setVoucher}
                  helperText="Acepta JPG, PNG, WEBP o PDF hasta 10MB."
                />

                <Button className="w-full" loading={submitTransferMutation.isPending} onClick={() => submitTransferMutation.mutate()}>
                  <ShieldCheck className="h-4 w-4" />
                  Enviar comprobante
                </Button>
              </div>
            ) : null}

            {selectedMethod !== "TRANSFER" ? (
              <div className="mt-6 rounded-[24px] border border-borderSoft bg-white p-5">
                <p className="text-sm text-slate-600">
                  {selectedMethod === "DEUNA_QR"
                    ? "Genera el QR y escanealo desde tu app de banca movil."
                    : `Inicia el cobro con ${paymentMethodLabels[selectedMethod]}.`}
                </p>
                <Button className="mt-4" loading={initiateGatewayMutation.isPending} onClick={handleGatewayAction}>
                  {getPaymentActionLabel(selectedMethod)}
                </Button>
              </div>
            ) : null}
          </Card>
        </div>

        <aside className="space-y-5 xl:sticky xl:top-28 xl:self-start">
          {(initiateGatewayMutation.isError || paymentStatusQuery.isError) ? (
            <AlertBanner error={initiateGatewayMutation.error || paymentStatusQuery.error} />
          ) : null}

          <Card className="p-6">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Resumen del pedido</p>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              {tickets.map((ticket) => (
                <div key={ticket.id} className="flex items-center justify-between gap-3 border-b border-dashed border-borderSoft pb-3">
                  <div>
                    <p className="font-semibold text-ink">{ticket.ticketType?.name || "Entrada"}</p>
                    <p className="text-xs text-slate-500">{ticket.holderName || order.buyerName}</p>
                  </div>
                  <span>{formatMoney(ticket.ticketType?.price)}</span>
                </div>
              ))}
            </div>
            <div className="mt-5 space-y-2 border-t border-borderSoft pt-4 text-sm text-slate-600">
              <div className="flex items-center justify-between"><span>Subtotal</span><span>{formatMoney(order.subtotal)}</span></div>
              <div className="flex items-center justify-between"><span>Fees</span><span>{formatMoney(order.feesTotal)}</span></div>
              <div className="flex items-center justify-between"><span>IVA</span><span>{formatMoney(order.taxTotal)}</span></div>
              <div className="flex items-center justify-between text-xl font-black text-primary"><span>Total</span><span>{formatMoney(order.total)}</span></div>
            </div>
            <div className="mt-5">
              <Link to={`/orden/${order.orderNumber}`} className="text-sm font-semibold text-primary">Ver estado de la orden</Link>
            </div>
          </Card>
        </aside>
      </div>

      <Modal isOpen={Boolean(sandboxGateway)} onClose={() => setSandboxGateway(null)} title="Modo sandbox activo" size="md">
        <div className="space-y-4">
          <AlertBanner
            variant="info"
            title="Pasarela en modo sandbox"
            message={`La integracion de ${sandboxGateway?.provider || "pago"} esta usando el modo local de pruebas.`}
            showCode={false}
          />
          <div className="rounded-2xl border border-borderSoft bg-surface p-4 text-sm text-slate-600">
            <p><strong>Orden:</strong> {order?.orderNumber}</p>
            <p><strong>Metodo:</strong> {sandboxGateway ? paymentMethodLabels[sandboxGateway.method] : "-"}</p>
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="ghost" onClick={() => setSandboxGateway(null)}>Cerrar</Button>
            <Button loading={simulateGatewayMutation.isPending} onClick={handleSandboxSimulation}>
              Simular pago aprobado
            </Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={showQrModal} onClose={() => setShowQrModal(false)} title="QR de pago Deuna" size="lg">
        <div className="space-y-5 text-center">
          {paymentStatusQuery.data?.orderStatus === "PAID" ? (
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-700">
              Pago confirmado. Redirigiendo...
            </div>
          ) : null}

          {deunaSession?.qrImageBase64 ? (
            <img src={deunaSession.qrImageBase64} alt="QR Deuna" className="mx-auto max-h-96 rounded-[28px] border border-borderSoft bg-white object-contain p-4" />
          ) : (
            <div className="mx-auto grid h-64 max-w-sm place-items-center rounded-[28px] border border-dashed border-borderSoft bg-surface text-slate-400">
              <QrCode className="h-16 w-16 text-primary" />
            </div>
          )}

          <div className="space-y-2 text-sm text-slate-600">
            <p>Escanea con tu app de banca movil.</p>
            {secondsLeft != null ? <p><strong>Expira en:</strong> {secondsLeft}s</p> : null}
            {deunaSession?.sandbox ? <p className="font-semibold text-primary">Modo sandbox activo</p> : null}
            {qrExpired ? <p className="font-semibold text-red-600">QR vencido, genera uno nuevo.</p> : null}
          </div>

          {paymentStatusQuery.isFetching ? (
            <div className="flex items-center justify-center gap-2 text-sm text-slate-500">
              <Spinner size="sm" />
              Verificando estado del pago...
            </div>
          ) : null}

          {order?.transferValidation ? (
            <p className="text-xs text-slate-500">Estado transferencia: {getTransferStatusLabel(order.transferValidation.reviewDecision || order.transferValidation.aiAnalysisStatus)}</p>
          ) : null}

          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="ghost" onClick={() => setShowQrModal(false)}>Cancelar</Button>
            {deunaSession?.sandbox ? (
              <Button loading={simulateGatewayMutation.isPending} onClick={handleDeunaSandboxSimulation}>
                Simular pago
              </Button>
            ) : null}
          </div>
        </div>
      </Modal>
    </div>
  );
}
