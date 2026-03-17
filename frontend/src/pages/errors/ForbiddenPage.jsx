import { ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";

export default function ForbiddenPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4 py-12">
      <Card className="w-full max-w-2xl p-10 text-center">
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-amber-100 text-amber-700">
          <ShieldAlert className="h-10 w-10" />
        </div>
        <p className="text-xs font-bold uppercase tracking-[0.32em] text-primary">403</p>
        <h1 className="mt-3 font-heading text-4xl font-extrabold uppercase text-ink">Acceso denegado</h1>
        <p className="mx-auto mt-4 max-w-xl text-textMuted">No tienes permisos para abrir esta seccion. Si crees que es un error, contacta al administrador del sistema.</p>
        <div className="mt-8 flex justify-center">
          <Link to="/login">
            <Button>Volver al login</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
