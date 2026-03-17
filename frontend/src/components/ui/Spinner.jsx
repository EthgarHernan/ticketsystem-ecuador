function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

const sizeClasses = {
  sm: "h-4 w-4 border-2",
  md: "h-8 w-8 border-[3px]",
  lg: "h-12 w-12 border-4",
};

function Spinner({ label = "Cargando", size = "md", className = "", centered = true }) {
  const spinner = (
    <div className={cn("animate-spin rounded-full border-current/20 border-t-current text-primary", sizeClasses[size] || sizeClasses.md, className)} />
  );

  if (!label) {
    return spinner;
  }

  return (
    <div className={cn("flex flex-col gap-3 text-center", centered && "items-center justify-center")}>
      {spinner}
      <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">{label}</p>
    </div>
  );
}

export function LoadingSpinner({ label = "Cargando", size = "md", className = "" }) {
  return <Spinner label={label} size={size} className={className} />;
}

export default Spinner;
