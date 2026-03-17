import { Inbox, ArrowUpDown } from "lucide-react";

import Pagination from "./Pagination";

function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

function SkeletonRows({ columnsCount }) {
  return Array.from({ length: 5 }).map((_, rowIndex) => (
    <tr key={`skeleton-${rowIndex}`} className="animate-pulse border-b border-borderSoft last:border-b-0">
      {Array.from({ length: columnsCount }).map((__, columnIndex) => (
        <td key={`skeleton-cell-${rowIndex}-${columnIndex}`} className="px-4 py-4">
          <div className="h-4 rounded-full bg-slate-200" />
        </td>
      ))}
    </tr>
  ));
}

export function Table({
  columns = [],
  data = [],
  loading = false,
  emptyMessage = "No hay registros para mostrar.",
  emptyIcon: EmptyIcon = Inbox,
  page = 1,
  totalPages = 1,
  onPageChange,
  sortKey,
  sortDirection = "asc",
  onSort,
  className = "",
}) {
  return (
    <div className={cn("overflow-hidden rounded-[24px] border border-borderSoft bg-white shadow-soft", className)}>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-borderSoft text-left">
          <thead className="bg-surface">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  style={column.width ? { width: column.width } : undefined}
                  className="px-4 py-3 text-xs font-bold uppercase tracking-[0.18em] text-textMuted"
                >
                  {column.sortable ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-2 text-left transition hover:text-primary"
                      onClick={() => onSort?.(column.key)}
                    >
                      {column.label}
                      <ArrowUpDown className={cn("h-3.5 w-3.5", sortKey === column.key ? "text-primary" : "text-textMuted")} />
                      {sortKey === column.key ? <span className="text-[10px]">{sortDirection === "desc" ? "DESC" : "ASC"}</span> : null}
                    </button>
                  ) : (
                    column.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? <SkeletonRows columnsCount={Math.max(columns.length, 1)} /> : null}

            {!loading && data.length > 0
              ? data.map((row, index) => (
                  <tr key={row.id || row.key || index} className="border-b border-borderSoft last:border-b-0 hover:bg-slate-50/80">
                    {columns.map((column) => (
                      <td key={`${column.key}-${row.id || index}`} className="px-4 py-4 align-top text-sm text-ink">
                        {column.render ? column.render(row, index) : row[column.key] ?? "-"}
                      </td>
                    ))}
                  </tr>
                ))
              : null}
          </tbody>
        </table>
      </div>

      {!loading && data.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
          <div className="rounded-full bg-slate-100 p-4 text-textMuted">
            <EmptyIcon className="h-6 w-6" />
          </div>
          <p className="text-sm font-medium text-textMuted">{emptyMessage}</p>
        </div>
      ) : null}

      {!loading && totalPages > 1 ? (
        <div className="border-t border-borderSoft px-4 py-4">
          <Pagination page={page} totalPages={totalPages} onPageChange={onPageChange} />
        </div>
      ) : null}
    </div>
  );
}

export default Table;
