import { BrowserQRCodeReader } from "@zxing/browser";
import { NotFoundException } from "@zxing/library";
import { AlertTriangle, Camera, CheckCircle2, Keyboard, RefreshCw, XCircle } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { useEffect, useMemo, useRef, useState } from "react";

import { post } from "../../lib/api";
import { useAuth } from "../../hooks/useAuth";
import { AlertBanner } from "../../components/ui/AlertBanner";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import Modal from "../../components/ui/Modal";
import Spinner from "../../components/ui/Spinner";

const RESET_DELAY = 3000;

function formatTimestamp(value) {
  if (!value) return format(new Date(), "dd/MM/yyyy HH:mm", { locale: es });

  try {
    return format(new Date(value), "dd/MM/yyyy HH:mm", { locale: es });
  } catch {
    return format(new Date(), "dd/MM/yyyy HH:mm", { locale: es });
  }
}

function mapInvalidReason(reason) {
  const reasonMap = {
    ALREADY_USED: "YA UTILIZADO",
    CANCELLED: "CANCELADO",
    INVALID_CODE: "NO ENCONTRADO",
    NOT_PAID: "PAGO PENDIENTE",
  };

  return reasonMap[reason] || reason || "TICKET INVALIDO";
}

function playBeep(type) {
  if (typeof window === "undefined") return;

  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;

  const context = new AudioContextClass();
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = "sine";
  oscillator.frequency.value = type === "success" ? 880 : 220;
  gain.gain.value = 0.05;

  oscillator.connect(gain);
  gain.connect(context.destination);

  oscillator.start();
  oscillator.stop(context.currentTime + (type === "success" ? 0.15 : 0.25));
  oscillator.onended = () => context.close().catch(() => undefined);
}

function ScannerResult({ mode, ticketInfo, errorInfo }) {
  const baseClass =
    mode === "valid"
      ? "bg-emerald-600 text-white"
      : "bg-red-600 text-white";

  if (mode === "valid") {
    const holderName =
      ticketInfo?.ticket?.holderName ||
      ticketInfo?.ticket?.holder ||
      ticketInfo?.holderName ||
      ticketInfo?.display?.subtitle ||
      "Titular no disponible";

    const eventName =
      ticketInfo?.event?.name ||
      ticketInfo?.ticket?.event?.name ||
      "Evento no disponible";

    const ticketType =
      ticketInfo?.ticket?.ticketTypeName ||
      ticketInfo?.ticket?.ticketType?.name ||
      "Entrada general";

    return (
      <div className={`flex min-h-screen flex-col items-center justify-center px-6 text-center ${baseClass}`}>
        <CheckCircle2 className="h-24 w-24" />
        <h1 className="mt-6 text-4xl font-black tracking-wide">TICKET VALIDO</h1>
        <div className="mt-8 w-full max-w-sm space-y-3 rounded-3xl bg-white/10 p-6 backdrop-blur">
          <p className="text-2xl font-semibold">{holderName}</p>
          <p className="text-lg font-medium text-white/85">{eventName}</p>
          <p className="text-base uppercase tracking-[0.18em] text-white/75">{ticketType}</p>
          <p className="text-sm text-white/80">Escaneado: {formatTimestamp(ticketInfo?.ticket?.scannedAt || new Date())}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex min-h-screen flex-col items-center justify-center px-6 text-center ${baseClass}`}>
      <XCircle className="h-24 w-24" />
      <h1 className="mt-6 text-4xl font-black tracking-wide">TICKET INVALIDO</h1>
      <div className="mt-8 w-full max-w-sm rounded-3xl bg-white/10 p-6 backdrop-blur">
        <p className="text-2xl font-semibold">{mapInvalidReason(errorInfo?.reason)}</p>
        {errorInfo?.display?.subtitle ? <p className="mt-3 text-base text-white/80">{errorInfo.display.subtitle}</p> : null}
      </div>
    </div>
  );
}

export default function Scanner() {
  const { party } = useAuth();
  const videoRef = useRef(null);
  const codeReaderRef = useRef(null);
  const resetTimerRef = useRef(null);
  const activeScanRef = useRef(false);
  const [mode, setMode] = useState("idle");
  const [manualMode, setManualMode] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [manualBusy, setManualBusy] = useState(false);
  const [ticketInfo, setTicketInfo] = useState(null);
  const [errorInfo, setErrorInfo] = useState(null);
  const [deviceError, setDeviceError] = useState(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const validatorName = useMemo(() => party?.displayName || "Validador", [party]);

  useEffect(() => {
    let mounted = true;

    async function startScanner() {
      if (!navigator?.mediaDevices?.enumerateDevices) {
        if (mounted) {
          setDeviceError("Este dispositivo o navegador no soporta acceso a camara.");
          setManualMode(true);
        }
        return;
      }

      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const cameras = devices.filter((device) => device.kind === "videoinput");

        if (!cameras.length) {
          if (mounted) {
            setDeviceError("No se detecto ninguna camara disponible. Puedes validar ingresando el codigo manualmente.");
            setManualMode(true);
          }
          return;
        }

        const codeReader = new BrowserQRCodeReader();
        codeReaderRef.current = codeReader;

        await codeReader.decodeFromVideoDevice(undefined, videoRef.current, async (result, error) => {
          if (result) {
            await validateTicket(result.getText());
            return;
          }

          if (error && !(error instanceof NotFoundException)) {
            const denied = String(error?.message || "").toLowerCase().includes("permission");
            if (denied && mounted) {
              setDeviceError("Activa el permiso de camara en tu navegador para usar el scanner.");
            }
          }
        });

        if (mounted) {
          setCameraReady(true);
          setDeviceError(null);
        }
      } catch (error) {
        if (!mounted) return;
        const denied = String(error?.message || "").toLowerCase().includes("permission");
        setDeviceError(
          denied
            ? "Activa el permiso de camara en tu navegador para usar el scanner."
            : "No fue posible iniciar la camara. Usa el modo manual o intenta nuevamente.",
        );
        setManualMode(true);
      }
    }

    startScanner();

    return () => {
      mounted = false;
      clearTimeout(resetTimerRef.current);
      try {
        codeReaderRef.current?.reset();
      } catch {
        // Ignore reset errors on unmount.
      }
    };
  }, []);

  function scheduleReset() {
    clearTimeout(resetTimerRef.current);
    resetTimerRef.current = setTimeout(() => {
      activeScanRef.current = false;
      setMode("idle");
      setTicketInfo(null);
      setErrorInfo(null);
      setManualCode("");
    }, RESET_DELAY);
  }

  async function validateTicket(code) {
    if (!code || activeScanRef.current) return;

    activeScanRef.current = true;
    setMode("idle");
    setTicketInfo(null);
    setErrorInfo(null);

    try {
      const response = await post("/scanner/validate", { qrCode: code });

      if (response.valid) {
        setMode("valid");
        setTicketInfo(response);
        navigator.vibrate?.(200);
        playBeep("success");
      } else {
        setMode("invalid");
        setErrorInfo(response);
        navigator.vibrate?.([100, 50, 100]);
        playBeep("error");
      }
    } catch (error) {
      setMode("invalid");
      setErrorInfo({
        reason: error?.code || "INVALID_CODE",
        display: {
          subtitle: error?.message || "No fue posible validar el codigo.",
        },
      });
      navigator.vibrate?.([100, 50, 100]);
      playBeep("error");
    } finally {
      setManualBusy(false);
      scheduleReset();
    }
  }

  async function handleManualValidation() {
    if (!manualCode.trim()) return;
    setManualBusy(true);
    await validateTicket(manualCode.trim());
  }

  function handleRetryCamera() {
    setDeviceError(null);
    setManualMode(false);
    setCameraReady(false);
    try {
      codeReaderRef.current?.reset();
    } catch {
      // Ignore camera reset issues on retry.
    }

    window.location.reload();
  }

  if (mode === "valid" || mode === "invalid") {
    return <ScannerResult mode={mode} ticketInfo={ticketInfo} errorInfo={errorInfo} />;
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0d0d0d] text-white">
      {!deviceError ? (
        <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" muted playsInline autoPlay />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0d0d0d] px-6">
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/5 p-6 text-center backdrop-blur">
            <AlertTriangle className="mx-auto h-16 w-16 text-amber-400" />
            <h1 className="mt-4 text-2xl font-black">Camara no disponible</h1>
            <p className="mt-3 text-sm text-white/75">{deviceError}</p>
            <div className="mt-6 flex flex-col gap-3">
              <Button type="button" onClick={handleRetryCamera}>
                <RefreshCw className="h-4 w-4" />
                Reintentar
              </Button>
              <Button type="button" variant="secondary" onClick={() => setManualMode(true)}>
                <Keyboard className="h-4 w-4" />
                Ingresar codigo manual
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="absolute inset-0 bg-black/35" />

      <div className="relative z-10 flex min-h-screen flex-col px-4 py-6">
        <div className="flex items-center justify-between text-sm text-white/80">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-white/50">Validador</p>
            <p className="text-lg font-semibold">{validatorName}</p>
          </div>
          <div className="rounded-full border border-white/15 bg-black/30 px-4 py-2 text-xs uppercase tracking-[0.18em] text-white/75">
            {cameraReady ? "Camara activa" : manualMode ? "Modo manual" : "Iniciando"}
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center py-8">
          {!manualMode ? (
            <>
              <div className="relative flex h-[60vh] w-full max-w-sm items-center justify-center rounded-[2.5rem] border border-white/10 bg-black/10 backdrop-blur-sm">
                <div className="absolute h-72 w-72 rounded-[2rem] border-4 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                <div className="absolute inset-x-10 top-10 flex items-center justify-between text-xs uppercase tracking-[0.2em] text-white/80">
                  <span>Escanea QR</span>
                  {cameraReady ? <Camera className="h-4 w-4" /> : <Spinner size="sm" />}
                </div>
              </div>
              <p className="mt-8 text-center text-base text-white/80">Apunta al codigo QR del ticket dentro del recuadro.</p>
              <Button type="button" variant="ghost" className="mt-5 text-white hover:bg-white/10" onClick={() => setManualMode(true)}>
                <Keyboard className="h-4 w-4" />
                Ingresar codigo manual
              </Button>
            </>
          ) : (
            <div className="w-full max-w-md rounded-[2rem] border border-white/10 bg-white/6 p-6 backdrop-blur">
              <h1 className="text-2xl font-black">Validacion manual</h1>
              <p className="mt-2 text-sm text-white/70">Usa este modo cuando el QR este danado o la camara no pueda leerlo.</p>
              <div className="mt-6 space-y-4">
                <Input
                  label="Codigo del ticket"
                  name="manual-code"
                  value={manualCode}
                  onChange={(event) => setManualCode(event.target.value)}
                  placeholder="Ej. 9e6a0e4a-7d41-4d52-8df5-..."
                  className="border-white/15 bg-white text-ink"
                />
                <div className="flex gap-3">
                  <Button type="button" className="flex-1" loading={manualBusy} onClick={handleManualValidation}>
                    Validar
                  </Button>
                  <Button type="button" variant="outline" className="border-white/20 text-white hover:bg-white/10" onClick={() => setManualMode(false)}>
                    Volver a camara
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <Modal isOpen={previewOpen} onClose={() => setPreviewOpen(false)} title="Vista previa de camara" size="lg">
        <div className="space-y-4 text-center">
          <div className="overflow-hidden rounded-3xl border border-borderSoft bg-black">
            <video className="mx-auto max-h-[70vh] w-full object-contain" muted playsInline autoPlay />
          </div>
          <Button type="button" onClick={() => setPreviewOpen(false)}>
            Cerrar
          </Button>
        </div>
      </Modal>
    </div>
  );
}
