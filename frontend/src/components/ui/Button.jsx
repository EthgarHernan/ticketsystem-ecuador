function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

const variantClasses = {
  primary: "border border-transparent bg-primary text-white hover:opacity-90 focus-visible:ring-primary/30",
  secondary: "border border-transparent bg-secondary text-white hover:opacity-90 focus-visible:ring-secondary/30",
  danger: "border border-transparent bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-200",
  ghost: "border border-transparent bg-transparent text-ink hover:bg-black/5 focus-visible:ring-black/10",
  outline: "border border-borderSoft bg-white text-ink hover:border-primary hover:text-primary focus-visible:ring-primary/20",
};

const sizeClasses = {
  sm: "min-h-9 px-4 py-2 text-xs",
  md: "min-h-11 px-5 py-3 text-sm",
  lg: "min-h-12 px-6 py-3.5 text-sm",
};

export function Button({
  children,
  className = "",
  variant = "primary",
  size = "md",
  type = "button",
  loading = false,
  disabled = false,
  ...props
}) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full font-bold uppercase tracking-[0.18em] transition duration-200 focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-60",
        sizeClasses[size] || sizeClasses.md,
        variantClasses[variant] || variantClasses.primary,
        className,
      )}
      disabled={isDisabled}
      aria-busy={loading}
      {...props}
    >
      {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current/25 border-t-current" /> : null}
      <span>{children}</span>
    </button>
  );
}

export default Button;
