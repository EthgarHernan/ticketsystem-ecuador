function CategoryFilter({ title, items, selectedItems, onToggle, accent = "bg-primary" }) {
  return (
    <div className="space-y-4 rounded-[24px] border border-borderSoft bg-white p-6 shadow-soft">
      <h3 className="font-heading text-xl font-extrabold uppercase tracking-[0.14em] text-ink">{title}</h3>
      <div className="space-y-3">
        {items.map((item) => {
          const checked = selectedItems.includes(item.value);

          return (
            <label key={item.value} className="flex cursor-pointer items-center gap-3 text-sm font-medium text-slate-600">
              <span className={`h-4 w-4 rounded-sm border ${checked ? accent : "bg-white"}`} />
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggle(item.value)}
                className="hidden"
              />
              <span>{item.label}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

export default CategoryFilter;
