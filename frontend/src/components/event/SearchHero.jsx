import { Search } from "lucide-react";

import { Button } from "../ui/Button";

function SearchHero({ value, onChange, onSubmit, compact = false }) {
  return (
    <form onSubmit={onSubmit} className={`mx-auto flex w-full max-w-4xl items-center gap-3 rounded-full border-2 border-primary bg-white p-2 shadow-ticket ${compact ? "mt-6" : "-mt-10 relative z-10"}`}>
      <div className="flex flex-1 items-center gap-3 px-4">
        <Search className="text-primary" />
        <input
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Que evento buscas?"
          className="w-full border-none bg-transparent py-3 text-sm outline-none md:text-base"
        />
      </div>
      <Button type="submit" className="px-5 py-3">Buscar</Button>
    </form>
  );
}

export default SearchHero;
