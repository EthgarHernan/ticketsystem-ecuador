import { ArrowDownRight, ArrowUpRight } from "lucide-react";

function formatValue(value, isCurrency, suffix) {
  if (typeof value !== "number") {
    return value ?? "-";
  }

  const formatted = isCurrency ? `$${value.toFixed(2)}` : new Intl.NumberFormat("es-EC").format(value);
  return suffix ? `${formatted}${suffix}` : formatted;
}

export function StatCard({ title, value, variation = null, icon: Icon, isCurrency = false, loading = false, suffix = "", valueClassName = "text-ink" }) {
  const isPositive = Number(variation) >= 0;

  return (
    <div className="rounded-[24px] border border-borderSoft bg-white p-5 shadow-soft">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-textMuted">{title}</p>
          {loading ? (
            <div className="space-y-2">
              <div className="h-8 w-28 animate-pulse rounded-full bg-slate-200" />
              <div className="h-4 w-20 animate-pulse rounded-full bg-slate-100" />
            </div>
          ) : (
            <>
              <p className={`text-3xl font-bold ${valueClassName}`}>{formatValue(value, isCurrency, suffix)}</p>
              {variation !== null ? (
                <div className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${isPositive ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
                  {isPositive ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                  <span>{Math.abs(Number(variation)).toFixed(1)}%</span>
                </div>
              ) : null}
            </>
          )}
        </div>

        {!loading && Icon ? (
          <div className="rounded-2xl bg-primary/10 p-3 text-primary">
            <Icon className="h-5 w-5" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default StatCard;
