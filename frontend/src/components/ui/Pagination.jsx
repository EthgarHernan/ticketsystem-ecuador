function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

export function Pagination({ page = 1, totalPages = 1, onPageChange, className = "" }) {
  if (totalPages <= 1) {
    return null;
  }

  const pages = [];
  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, start + 4);

  for (let index = start; index <= end; index += 1) {
    pages.push(index);
  }

  return (
    <nav className={cn("flex items-center justify-between gap-3", className)} aria-label="Paginacion">
      <button
        type="button"
        className="rounded-full border border-borderSoft px-4 py-2 text-sm font-medium text-ink transition hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
        onClick={() => onPageChange?.(page - 1)}
        disabled={page <= 1}
      >
        Anterior
      </button>

      <div className="flex items-center gap-2">
        {pages.map((pageNumber) => (
          <button
            key={pageNumber}
            type="button"
            className={cn(
              "h-10 w-10 rounded-full border text-sm font-semibold transition",
              pageNumber === page
                ? "border-transparent bg-primary text-white"
                : "border-borderSoft bg-white text-ink hover:border-primary hover:text-primary",
            )}
            onClick={() => onPageChange?.(pageNumber)}
          >
            {pageNumber}
          </button>
        ))}
      </div>

      <button
        type="button"
        className="rounded-full border border-borderSoft px-4 py-2 text-sm font-medium text-ink transition hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
        onClick={() => onPageChange?.(page + 1)}
        disabled={page >= totalPages}
      >
        Siguiente
      </button>
    </nav>
  );
}

export default Pagination;
