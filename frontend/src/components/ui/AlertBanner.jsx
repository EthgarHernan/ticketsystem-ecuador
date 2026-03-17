import { AlertCircle, AlertTriangle, CheckCircle2, Copy, Info } from "lucide-react";

import { Button } from "./Button";

const variants = {
  error: {
    wrapper: "border-red-200 bg-red-50 text-red-800",
    icon: AlertCircle,
  },
  warning: {
    wrapper: "border-amber-200 bg-amber-50 text-amber-900",
    icon: AlertTriangle,
  },
  success: {
    wrapper: "border-emerald-200 bg-emerald-50 text-emerald-800",
    icon: CheckCircle2,
  },
  info: {
    wrapper: "border-sky-200 bg-sky-50 text-sky-800",
    icon: Info,
  },
};

export function AlertBanner({
  variant = "error",
  title,
  message,
  error,
  showCode = true,
  className = "",
}) {
  const config = variants[variant] || variants.error;
  const Icon = config.icon;
  const code = error?.code;
  const bodyMessage = message || error?.message;
  const action = error?.action;

  async function handleCopy() {
    if (!code) {
      return;
    }

    await navigator.clipboard.writeText(code);
  }

  return (
    <div className={`rounded-[24px] border px-5 py-4 ${config.wrapper} ${className}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Icon className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="space-y-1">
            {title ? <p className="font-semibold">{title}</p> : null}
            {bodyMessage ? <p className="text-sm">{bodyMessage}</p> : null}
            {action ? <p className="text-sm opacity-80">{action}</p> : null}
            {showCode && code ? <p className="text-xs font-bold uppercase tracking-[0.18em]">Codigo: {code}</p> : null}
          </div>
        </div>

        {showCode && code ? (
          <Button variant="ghost" className="!px-3 !py-2 !text-[11px]" onClick={handleCopy}>
            <Copy className="h-3.5 w-3.5" />
            Copiar codigo de error
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export default AlertBanner;
