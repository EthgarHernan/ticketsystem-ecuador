import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";

function formatDateValue(value, includeTime) {
  if (!value) {
    return "";
  }

  try {
    const date = value.includes("T") ? new Date(value) : parseISO(`${value}T00:00:00`);
    return format(date, includeTime ? "dd/MM/yyyy HH:mm" : "dd/MM/yyyy", { locale: es });
  } catch (error) {
    return value;
  }
}

export function DatePicker({
  label,
  error,
  helperText,
  value,
  className = "",
  includeTime = false,
  ...props
}) {
  return (
    <label className="block space-y-2">
      {label ? <span className="text-sm font-semibold text-ink">{label}</span> : null}
      <input
        type={includeTime ? "datetime-local" : "date"}
        value={value || ""}
        className={`w-full rounded-2xl border bg-white px-4 py-3 text-sm text-ink outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 ${error ? "border-red-300 focus:border-red-500 focus:ring-red-100" : "border-borderSoft"} ${className}`}
        {...props}
      />
      {value ? <p className="text-xs text-textMuted">{formatDateValue(value, includeTime)}</p> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {!error && helperText ? <p className="text-sm text-textMuted">{helperText}</p> : null}
    </label>
  );
}

export default DatePicker;
