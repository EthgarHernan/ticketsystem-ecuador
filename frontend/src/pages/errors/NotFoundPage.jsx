import { SearchX } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4 py-12">
      <Card className="w-full max-w-2xl p-10 text-center">
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-slate-100 text-primary">
          <SearchX className="h-10 w-10" />
        </div>
        <p className="text-xs font-bold uppercase tracking-[0.32em] text-primary">404</p>
        <h1 className="mt-3 font-heading text-4xl font-extrabold uppercase text-ink">Pagina no encontrada</h1>
        <p className="mx-auto mt-4 max-w-xl text-textMuted">La ruta que buscas no existe o fue movida. Puedes volver al inicio y continuar navegando desde alli.</p>
        <div className="mt-8 flex justify-center">
          <Link to="/">
            <Button>Volver al inicio</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
