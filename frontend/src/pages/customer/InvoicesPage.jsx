import { useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Table from "../../components/ui/Table";
import Spinner from "../../components/ui/Spinner";
import { get } from "../../lib/api";

function statusVariant(status) {
  return { AUTHORIZED: "success", PENDING: "warning", REJECTED: "danger" }[status] || "neutral";
}

function statusLabel(status) {
  return { AUTHORIZED: "Autorizada", PENDING: "Procesando", REJECTED: "Rechazada" }[status] || status;
}

export default function InvoicesPage() {
  const invoicesQuery = useQuery({ queryKey: ["customer-invoices"], queryFn: () => get("/customer/invoices") });

  if (invoicesQuery.isLoading) return <div className="flex min-h-[40vh] items-center justify-center"><Spinner size="lg" /></div>;
  if (invoicesQuery.error) return <AlertBanner error={invoicesQuery.error} />;

  const data = invoicesQuery.data?.data || [];

  if (!data.length) {
    return (
      <Card className="p-10 text-center">
        <FileText className="mx-auto h-16 w-16 text-textMuted" />
        <h1 className="mt-4 text-2xl font-black text-ink">No tienes facturas emitidas aun</h1>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Mis facturas</p>
        <h1 className="mt-2 text-3xl font-black text-ink">Comprobantes electronicos</h1>
      </div>
      <Table
        data={data}
        columns={[
          { key: "invoiceNumber", label: "Numero", render: (row) => row.invoiceNumber || row.accessKey || "Pendiente" },
          { key: "date", label: "Fecha", render: (row) => format(new Date(row.issuedAt || row.createdAt), "dd/MM/yyyy", { locale: es }) },
          { key: "event", label: "Evento", render: (row) => row.order?.event?.name || "Sin evento" },
          { key: "total", label: "Total", render: (row) => `$${Number(row.order?.total || 0).toFixed(2)}` },
          { key: "status", label: "Estado SRI", render: (row) => <Badge variant={statusVariant(row.status)}>{statusLabel(row.status)}</Badge> },
          {
            key: "actions",
            label: "Acciones",
            render: (row) => (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={!row.pdfUrl} title={!row.pdfUrl ? "PDF no disponible" : undefined} onClick={() => row.pdfUrl && window.open(row.pdfUrl, "_blank")}>PDF</Button>
                <Button variant="outline" disabled={!row.xmlUrl} title={!row.xmlUrl ? "XML no disponible" : undefined} onClick={() => row.xmlUrl && window.open(row.xmlUrl, "_blank")}>XML</Button>
                {row.status === "REJECTED" ? <span className="text-xs text-red-600" title="La factura fue rechazada por el SRI">Revisar</span> : null}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
