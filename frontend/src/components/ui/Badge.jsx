function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

const variants = {
  success: "bg-emerald-100 text-emerald-700",
  warning: "bg-amber-100 text-amber-800",
  danger: "bg-red-100 text-red-700",
  info: "bg-sky-100 text-sky-700",
  neutral: "bg-slate-100 text-slate-700",
  soldout: "bg-accent text-white",
  presale: "bg-primary text-white",
  paid: "bg-emerald-500 text-white",
  pending: "bg-amber-400 text-ink",
  cancelled: "bg-slate-300 text-slate-700",
  default: "bg-slate-900 text-white",
};

export function Badge({ children, variant = "default", className = "" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-[0.18em]",
        variants[variant] || variants.default,
        className,
      )}
    >
      {children}
    </span>
  );
}

export default Badge;
