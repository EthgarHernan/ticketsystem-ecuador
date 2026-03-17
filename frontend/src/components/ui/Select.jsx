function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

export function Select({ label, error, helperText, options = [], placeholder = "Selecciona una opcion", className = "", ...props }) {
  return (
    <label className="block space-y-2">
      {label ? <span className="text-sm font-semibold text-ink">{label}</span> : null}
      <select
        className={cn(
          "w-full rounded-2xl border bg-white px-4 py-3 text-sm text-ink outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:cursor-not-allowed disabled:bg-surface",
          error ? "border-red-300 focus:border-red-500 focus:ring-red-100" : "border-borderSoft",
          className,
        )}
        {...props}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => {
          const value = typeof option === "object" ? option.value : option;
          const labelText = typeof option === "object" ? option.label : option;

          return (
            <option key={value} value={value}>
              {labelText}
            </option>
          );
        })}
      </select>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {!error && helperText ? <p className="text-sm text-textMuted">{helperText}</p> : null}
    </label>
  );
}

export default Select;
