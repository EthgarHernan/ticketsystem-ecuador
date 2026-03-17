import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles, Upload } from "lucide-react";
import toast from "react-hot-toast";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import FileUpload from "../../components/ui/FileUpload";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { loadTheme } from "../../lib/theme";
import { get, postForm, put } from "../../lib/api";

const tabs = [
  { key: "company", label: "Empresa" },
  { key: "appearance", label: "Apariencia" },
  { key: "sri", label: "SRI" },
  { key: "notifications", label: "Notificaciones" },
];

function mapSettings(settings) {
  return Object.fromEntries((settings || []).map((item) => [item.key, item.value || ""]));
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-4 py-2 text-sm font-bold uppercase tracking-[0.18em] transition ${active ? "bg-primary text-white" : "bg-white text-ink shadow-soft hover:text-primary"}`}
    >
      {children}
    </button>
  );
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("company");
  const [values, setValues] = useState({});
  const [logoFile, setLogoFile] = useState(null);
  const [certificateFile, setCertificateFile] = useState(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => get("/admin/settings"),
  });

  useEffect(() => {
    if (data?.data) {
      setValues(mapSettings(data.data));
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const nextValues = { ...values };

      if (logoFile) {
        const logoForm = new FormData();
        logoForm.append("file", logoFile);
        const upload = await postForm("/admin/upload", logoForm);
        nextValues.company_logo_url = upload.url;
      }

      if (certificateFile) {
        nextValues.sri_certificate_path = certificateFile.name;
      }

      const settings = Object.entries(nextValues).map(([key, value]) => ({ key, value: value ?? "" }));
      const response = await put("/admin/settings", { settings });
      return { response, nextValues };
    },
    onSuccess: async ({ nextValues }) => {
      setValues(nextValues);
      toast.success("Configuracion actualizada correctamente");
      queryClient.invalidateQueries({ queryKey: ["admin-settings"] });
      await loadTheme();
    },
    onError: (mutationError) => {
      toast.error(mutationError.message || "No se pudo guardar la configuracion");
    },
  });

  const testEmailDisabled = true;
  const currentEnvironment = values.sri_environment || "pruebas";
  const logoPreview = logoFile || values.company_logo_url || "";

  function setField(key, value) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function handleAppearanceChange(key, value, cssVar) {
    setField(key, value);
    if (typeof document !== "undefined") {
      document.documentElement.style.setProperty(cssVar, value);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Panel Admin</p>
        <h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">Configuracion</h1>
      </div>

      {error ? <AlertBanner error={error} /> : null}

      <div className="flex flex-wrap gap-3">
        {tabs.map((tab) => <TabButton key={tab.key} active={activeTab === tab.key} onClick={() => setActiveTab(tab.key)}>{tab.label}</TabButton>)}
      </div>

      {isLoading ? <Card className="p-8 text-center text-textMuted">Cargando configuracion...</Card> : null}

      {!isLoading ? (
        <Card className="p-6">
          {activeTab === "company" ? (
            <div className="grid gap-4 md:grid-cols-2">
              <Input label="Nombre empresa" value={values.company_name || ""} onChange={(e) => setField("company_name", e.target.value)} />
              <Input label="Tagline" value={values.company_tagline || ""} onChange={(e) => setField("company_tagline", e.target.value)} />
              <Input label="Email" value={values.company_email || ""} onChange={(e) => setField("company_email", e.target.value)} />
              <Input label="Telefono" value={values.company_phone || ""} onChange={(e) => setField("company_phone", e.target.value)} />
              <Input label="WhatsApp" value={values.company_whatsapp || ""} onChange={(e) => setField("company_whatsapp", e.target.value)} />
              <Input label="Direccion" value={values.company_address || ""} onChange={(e) => setField("company_address", e.target.value)} />
              <div className="md:col-span-2">
                <FileUpload label="Logo de la empresa" mode="image" value={logoPreview} onChange={setLogoFile} helperText="Se subira al guardar los cambios." />
              </div>
            </div>
          ) : null}

          {activeTab === "appearance" ? (
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-3">
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-ink">Color primario</span>
                  <input type="color" value={values.primary_color || "#6B3FA0"} onChange={(e) => handleAppearanceChange("primary_color", e.target.value, "--color-primary")} className="h-12 w-full rounded-2xl border border-borderSoft bg-white p-2" />
                </label>
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-ink">Color secundario</span>
                  <input type="color" value={values.secondary_color || "#FF6B35"} onChange={(e) => handleAppearanceChange("secondary_color", e.target.value, "--color-secondary")} className="h-12 w-full rounded-2xl border border-borderSoft bg-white p-2" />
                </label>
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-ink">Color acento</span>
                  <input type="color" value={values.accent_color || "#FFD700"} onChange={(e) => handleAppearanceChange("accent_color", e.target.value, "--color-accent")} className="h-12 w-full rounded-2xl border border-borderSoft bg-white p-2" />
                </label>
              </div>
              <div className="rounded-[28px] border border-borderSoft bg-bgDark p-6 text-white">
                <p className="text-xs font-bold uppercase tracking-[0.24em] text-white/60">Preview en vivo</p>
                <div className="mt-5 grid gap-4 md:grid-cols-3">
                  <div className="rounded-[24px] p-5 text-white shadow-soft" style={{ backgroundColor: values.primary_color || "#6B3FA0" }}>Primario</div>
                  <div className="rounded-[24px] p-5 text-white shadow-soft" style={{ backgroundColor: values.secondary_color || "#FF6B35" }}>Secundario</div>
                  <div className="rounded-[24px] p-5 text-ink shadow-soft" style={{ backgroundColor: values.accent_color || "#FFD700" }}>Acento</div>
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === "sri" ? (
            <div className="space-y-5">
              {currentEnvironment === "produccion" ? (
                <AlertBanner variant="error" title="Modo produccion" message="Los cambios en produccion afectan facturacion real" showCode={false} />
              ) : null}
              <div className="grid gap-4 md:grid-cols-2">
                <Input label="RUC" value={values.company_ruc || values.sri_ruc || ""} onChange={(e) => setField("sri_ruc", e.target.value)} />
                <Input label="Razon social" value={values.sri_razon_social || values.company_name || ""} onChange={(e) => setField("sri_razon_social", e.target.value)} />
                <Input label="Establecimiento" value={values.sri_establishment || ""} onChange={(e) => setField("sri_establishment", e.target.value)} />
                <Input label="Punto de emision" value={values.sri_emission_point || ""} onChange={(e) => setField("sri_emission_point", e.target.value)} />
                <Select label="Ambiente" value={currentEnvironment} onChange={(e) => setField("sri_environment", e.target.value)} options={[{ value: "pruebas", label: "Pruebas" }, { value: "produccion", label: "Produccion" }]} />
                <Input label="Secuencial" value={values.sri_sequential || ""} onChange={(e) => setField("sri_sequential", e.target.value)} />
                <div className="md:col-span-2">
                  <FileUpload label="Certificado .p12" mode="document" value={certificateFile ? certificateFile.name : values.sri_certificate_path || ""} onChange={setCertificateFile} helperText="En esta version se guarda la referencia del archivo; la carga fisica del certificado depende del deploy." />
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === "notifications" ? (
            <div className="space-y-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.24em] text-textMuted">SMTP</p>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <Input label="Host SMTP" value={values.smtp_host || ""} onChange={(e) => setField("smtp_host", e.target.value)} />
                  <Input label="Puerto SMTP" value={values.smtp_port || ""} onChange={(e) => setField("smtp_port", e.target.value)} />
                  <Input label="Usuario SMTP" value={values.smtp_user || ""} onChange={(e) => setField("smtp_user", e.target.value)} />
                  <Input label="Password SMTP" type="password" value={values.smtp_password || ""} onChange={(e) => setField("smtp_password", e.target.value)} />
                  <Input label="From name" value={values.smtp_from_name || ""} onChange={(e) => setField("smtp_from_name", e.target.value)} />
                  <Input label="From email" value={values.smtp_from_email || ""} onChange={(e) => setField("smtp_from_email", e.target.value)} />
                </div>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.24em] text-textMuted">Twilio</p>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <Input label="Account SID" value={values.twilio_account_sid || ""} onChange={(e) => setField("twilio_account_sid", e.target.value)} />
                  <Input label="Auth Token" type="password" value={values.twilio_auth_token || ""} onChange={(e) => setField("twilio_auth_token", e.target.value)} />
                  <Input label="WhatsApp From" value={values.twilio_whatsapp_from || ""} onChange={(e) => setField("twilio_whatsapp_from", e.target.value)} />
                  <Input label="SMS From" value={values.twilio_sms_from || ""} onChange={(e) => setField("twilio_sms_from", e.target.value)} />
                </div>
              </div>
              <div className="flex justify-end">
                <Button variant="outline" disabled title="Proximamente">
                  <Sparkles className="h-4 w-4" />
                  Probar email
                </Button>
              </div>
            </div>
          ) : null}

          <div className="mt-8 flex justify-end gap-3 border-t border-borderSoft pt-6">
            <Button variant="ghost" onClick={() => queryClient.invalidateQueries({ queryKey: ["admin-settings"] })}>Recargar</Button>
            <Button onClick={() => saveMutation.mutate()} loading={saveMutation.isPending}><Upload className="h-4 w-4" />Guardar cambios</Button>
          </div>
        </Card>
      ) : null}
    </div>
  );
}

