import { forwardRef } from "react";

function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

function FieldShell({ label, error, helperText, loading, children }) {
  return (
    <label className="block space-y-2">
      {label ? <span className="text-sm font-semibold text-ink">{label}</span> : null}
      <div className="relative">
        {children}
        {loading ? <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-textMuted">...</span> : null}
      </div>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {!error && helperText ? <p className="text-sm text-textMuted">{helperText}</p> : null}
    </label>
  );
}

export const Input = forwardRef(function Input(
  { label, error, helperText, loading = false, className = "", ...props },
  ref,
) {
  return (
    <FieldShell label={label} error={error} helperText={helperText} loading={loading}>
      <input
        ref={ref}
        className={cn(
          "w-full rounded-2xl border bg-white px-4 py-3 text-sm text-ink outline-none transition placeholder:text-textMuted focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:cursor-not-allowed disabled:bg-surface",
          error ? "border-red-300 focus:border-red-500 focus:ring-red-100" : "border-borderSoft",
          className,
        )}
        {...props}
      />
    </FieldShell>
  );
});

export default Input;
