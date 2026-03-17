import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, Plus, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { useNavigate, useParams } from "react-router-dom";
import { z } from "zod";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import DatePicker from "../../components/ui/DatePicker";
import FileUpload from "../../components/ui/FileUpload";
import Input from "../../components/ui/Input";
import Modal from "../../components/ui/Modal";
import Select from "../../components/ui/Select";
import Spinner from "../../components/ui/Spinner";
import Textarea from "../../components/ui/Textarea";
import { get, post, postForm, put } from "../../lib/api";

const TABS = ["general", "venue", "taxonomy", "tickets", "payments", "promotions"];
const TAB_LABELS = { general: "General", venue: "Lugar y Fechas", taxonomy: "Taxonomias", tickets: "Entradas", payments: "Pagos", promotions: "Promociones" };
const STATUSES = [{ value: "DRAFT", label: "Borrador" }, { value: "PRESALE", label: "Preventa" }, { value: "PUBLISHED", label: "Publicado" }];
const METHODS = ["PAYPHONE_CARD", "PAYPHONE_WALLET", "DATAFAST_WEB", "DEUNA_QR", "TRANSFER"];
const schema = z.object({ name: z.string().min(3), slug: z.string().min(3), description: z.string().min(10), status: z.enum(["DRAFT", "PRESALE", "PUBLISHED"]), venueId: z.string().min(1), date: z.string().min(1), time: z.string().min(1), ticketTypes: z.array(z.object({ name: z.string().min(2), quantity: z.any() })).min(1), paymentMethods: z.array(z.string()).min(1) });

const slugify = (text = "") => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ñ/gi, "n").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const toDate = (value) => value ? new Date(value).toISOString().slice(0, 10) : "";
const toLocal = (value) => { if (!value) return ""; const d = new Date(value); const o = d.getTimezoneOffset(); return new Date(d.getTime() - o * 60000).toISOString().slice(0, 16); };
const asset = (url) => (!url ? null : /^https?:\/\//i.test(url) ? url : `http://localhost:3001${url}`);
const baseSchedule = () => ({ label: "Funcion principal", startAt: "", endAt: "", description: "" });
const baseTicket = () => ({ name: "General", description: "", price: 0, quantity: 100, color: "#D4A017", saleStartsAt: "", saleEndsAt: "", minPerOrder: 1, maxPerOrder: 6, sortOrder: 0 });
const basePromo = () => ({ code: "", discountType: "PERCENTAGE", value: 10, startsAt: "", endsAt: "", maxUses: 100, isActive: true });
const defaults = () => ({ name: "", slug: "", description: "", imageUrl: "", status: "DRAFT", isFeatured: false, isFree: false, minAge: "", venueId: "", venueText: "", date: "", time: "", schedules: [baseSchedule()], taxonomySelections: { category: [], city: [], audience: [], tag: [] }, ticketTypes: [baseTicket()], paymentMethods: ["PAYPHONE_CARD", "TRANSFER"], paymentConfig: { taxRateId: "", reserveMinutes: 15, bankName: "", accountNumber: "", accountType: "AHORROS", accountHolder: "", ruc: "" }, promotions: [basePromo()] });

async function fetchEvent(id) {
  const results = await Promise.all(["DRAFT", "PRESALE", "PUBLISHED", "CANCELLED"].map((status) => get("/events", { status, page: 1, limit: 100 })));
  const event = results.flatMap((r) => r.events || []).find((item) => item.id === id);
  if (!event) throw new Error("No se encontro el evento a editar.");
  return event;
}

function normalize(event) {
  const sel = { category: [], city: [], audience: [], tag: [] };
  (event.terms || []).forEach((term) => { if (sel[term.taxonomy?.slug]) sel[term.taxonomy.slug].push(term.id); });
  return {
    name: event.name || "", slug: event.slug || "", description: event.description || "", imageUrl: event.imageUrl || "", status: event.status || "DRAFT", isFeatured: !!event.isFeatured, isFree: !!event.isFree, minAge: event.minAge ?? "", venueId: event.venueId || "", venueText: event.venueText || event.venue?.name || "", date: toDate(event.date), time: event.time || "",
    schedules: event.schedules?.length ? event.schedules.map((s) => ({ label: s.label || "", startAt: toLocal(s.startAt), endAt: toLocal(s.endAt), description: s.notes || "" })) : [baseSchedule()],
    taxonomySelections: sel,
    ticketTypes: event.ticketTypes?.length ? event.ticketTypes.map((t, i) => ({ name: t.name || "", description: t.description || "", price: t.price ?? 0, quantity: t.quantity ?? 0, color: t.color || "#D4A017", saleStartsAt: toLocal(t.saleStartsAt), saleEndsAt: toLocal(t.saleEndsAt), minPerOrder: t.minPerOrder ?? 1, maxPerOrder: t.maxPerOrder ?? 6, sortOrder: t.sortOrder ?? i })) : [baseTicket()],
    paymentMethods: [...(event.paymentConfig?.allowCard ? ["PAYPHONE_CARD"] : []), ...(event.paymentConfig?.allowTransfer ? ["TRANSFER"] : [])],
    paymentConfig: { taxRateId: event.paymentConfig?.taxRateId || event.paymentConfig?.taxRate?.id || "", reserveMinutes: event.paymentConfig?.reserveMinutes ?? 15, bankName: "", accountNumber: "", accountType: "AHORROS", accountHolder: "", ruc: "" },
    promotions: event.promotions?.length ? event.promotions.map((p) => ({ code: p.code || "", discountType: p.discountType || "PERCENTAGE", value: p.value ?? 0, startsAt: toLocal(p.startsAt), endsAt: toLocal(p.endsAt), maxUses: p.usageLimit ?? 0, isActive: p.isActive !== false })) : [basePromo()],
  };
}

function MultiBox({ title, terms = [], selected = [], onToggle }) {
  const [search, setSearch] = useState("");
  const items = terms.filter((term) => term.name.toLowerCase().includes(search.trim().toLowerCase()));
  return <Card className="p-4"><div className="flex items-center justify-between"><p className="font-semibold text-ink">{title}</p><Badge variant="info">{selected.length}</Badge></div><div className="mt-3"><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Buscar ${title.toLowerCase()}`} /></div><div className="mt-4 max-h-56 space-y-2 overflow-y-auto pr-1">{items.length ? items.map((term) => <label key={term.id} className="flex items-center justify-between rounded-2xl border border-borderSoft px-3 py-2"><span className="text-sm font-medium text-ink">{term.name}</span><input type="checkbox" checked={selected.includes(term.id)} onChange={() => onToggle(term.id)} className="h-4 w-4 rounded border-borderSoft text-primary focus:ring-primary" /></label>) : <p className="rounded-2xl border border-dashed border-borderSoft px-4 py-5 text-center text-sm text-textMuted">No hay terminos para mostrar.</p>}</div></Card>;
}

export default function EventFormPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { id } = useParams();
  const isEdit = Boolean(id);
  const [tab, setTab] = useState("general");
  const [slugTouched, setSlugTouched] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [venueOpen, setVenueOpen] = useState(false);
  const [venueForm, setVenueForm] = useState({ name: "", address: "", city: "", capacity: "", googleMapsUrl: "" });
  const { register, control, reset, watch, setValue, trigger, handleSubmit, formState: { errors }, getValues } = useForm({ resolver: zodResolver(schema), defaultValues: defaults() });
  const schedules = useFieldArray({ control, name: "schedules" });
  const tickets = useFieldArray({ control, name: "ticketTypes" });
  const promotions = useFieldArray({ control, name: "promotions" });
  const refs = useQuery({ queryKey: ["event-form-refs"], queryFn: async () => { const [taxonomies, venues, taxRates] = await Promise.all([get("/taxonomies"), get("/venues"), get("/settings/tax-rates")]); return { taxonomies: taxonomies.data || [], venues: venues.data || [], taxRates: taxRates.data || [] }; } });
  const eventQuery = useQuery({ queryKey: ["admin-event", id], queryFn: () => fetchEvent(id), enabled: isEdit });
  const upload = useMutation({ mutationFn: async (file) => { const fd = new FormData(); fd.append("file", file); return postForm("/admin/upload", fd); }, onSuccess: (r) => { setValue("imageUrl", r.url, { shouldDirty: true }); toast.success("Flyer subido correctamente."); }, onError: (e) => toast.error(e.message || "No se pudo subir la imagen.") });
  const createVenue = useMutation({ mutationFn: (payload) => post("/venues", payload), onSuccess: (r) => { queryClient.invalidateQueries({ queryKey: ["event-form-refs"] }); setValue("venueId", r.data.id, { shouldValidate: true }); setValue("venueText", r.data.name || ""); setVenueOpen(false); setVenueForm({ name: "", address: "", city: "", capacity: "", googleMapsUrl: "" }); toast.success("Venue creado correctamente."); }, onError: (e) => toast.error(e.message || "No se pudo crear el venue.") });
  const save = useMutation({ mutationFn: (payload) => isEdit ? put(`/events/${id}`, payload) : post("/events", payload), onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["admin-events"] }); toast.success(isEdit ? "Evento actualizado correctamente." : "Evento creado correctamente."); navigate("/admin/eventos"); }, onError: (e) => setSubmitError(e) });
  const values = watch();

  // Deteccion de posibles duplicados
  const { data: allEvents } = useQuery({
    queryKey: ["admin-events-all"],
    queryFn: () => get("/events", { limit: 200 }),
    staleTime: 30000,
  });

  const duplicateWarning = useMemo(() => {
    if (!values.name || values.name.length < 4) return null;
    if (!allEvents?.events) return null;
    const currentId = isEdit ? id : null;
    const nameLower = values.name.toLowerCase().trim();
    const inputDate = values.date ? new Date(values.date).toDateString() : null;
    return allEvents.events.find((e) => {
      if (e.id === currentId) return false;
      const eventName = String(e.name || "").toLowerCase().trim();
      const sameName = eventName.includes(nameLower) || nameLower.includes(eventName);
      const sameDate = inputDate && new Date(e.date).toDateString() === inputDate;
      const sameVenue =
        (values.venueId && e.venueId === values.venueId) ||
        (values.venueText && e.venueText &&
          e.venueText.toLowerCase().includes(values.venueText.toLowerCase().trim().slice(0, 10)));
      return sameName && (sameDate || sameVenue);
    }) || null;
  }, [values.name, values.date, values.venueId, values.venueText, allEvents, isEdit, id]);

  const [bypassWarning, setBypassWarning] = useState(false);
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  const [pendingPayload, setPendingPayload] = useState(null);
  const taxMap = useMemo(() => Object.fromEntries((refs.data?.taxonomies || []).map((t) => [t.slug, t])), [refs.data]);
  const currentIndex = TABS.indexOf(tab);

  useEffect(() => { if (!slugTouched) setValue("slug", slugify(values.name || ""), { shouldDirty: true }); }, [values.name, setValue, slugTouched]);
  useEffect(() => { if (values.isFree) (getValues("ticketTypes") || []).forEach((_, index) => setValue(`ticketTypes.${index}.price`, 0, { shouldDirty: true })); }, [getValues, setValue, values.isFree]);
  useEffect(() => { if (eventQuery.data) { reset(normalize(eventQuery.data)); setSlugTouched(true); } }, [eventQuery.data, reset]);

  const venueOptions = (refs.data?.venues || []).map((v) => ({ value: v.id, label: v.name }));
  const taxOptions = (refs.data?.taxRates || []).map((t) => ({ value: t.id, label: `${t.label} (${t.percentage}%)${t.isDefault ? " · Default" : ""}` }));
  const cityOptions = (taxMap.city?.terms || []).map((term) => ({ value: term.name, label: term.name }));
  const tabFields = { general: ["name", "slug", "description", "status"], venue: ["venueId", "date", "time"], taxonomy: [], tickets: ["ticketTypes"], payments: ["paymentMethods"], promotions: [] };

  async function nextTab() { const ok = tabFields[tab].length ? await trigger(tabFields[tab]) : true; if (!ok) return toast.error("Revisa los campos requeridos antes de continuar."); if (TABS[currentIndex + 1]) setTab(TABS[currentIndex + 1]); }
  function toggleTerm(group, termId) { const current = new Set(values.taxonomySelections?.[group] || []); current.has(termId) ? current.delete(termId) : current.add(termId); setValue(`taxonomySelections.${group}`, [...current], { shouldDirty: true }); }
  function toggleMethod(method) { const current = new Set(values.paymentMethods || []); current.has(method) ? current.delete(method) : current.add(method); setValue("paymentMethods", [...current], { shouldValidate: true, shouldDirty: true }); }
  function saveVenue() { createVenue.mutate({ name: venueForm.name, address: venueForm.address || null, city: venueForm.city || null, capacity: venueForm.capacity ? Number(venueForm.capacity) : null, mapsUrl: venueForm.googleMapsUrl || null }); }
  function payload(v) { const methods = new Set(v.paymentMethods || []); const first = v.schedules?.[0]; return { name: v.name, slug: v.slug, description: v.description, imageUrl: v.imageUrl || "", status: v.status, isFeatured: !!v.isFeatured, isFree: !!v.isFree, minAge: v.minAge === "" ? null : Number(v.minAge), venueId: v.venueId, venueText: v.venueText || null, date: first?.startAt || `${v.date}T${v.time}`, time: v.time, terms: Object.values(v.taxonomySelections || {}).flat(), schedules: (v.schedules || []).filter((s) => s.startAt).map((s, i) => ({ label: s.label || `Funcion ${i + 1}`, startAt: s.startAt, endAt: s.endAt || null, notes: s.description || null, sortOrder: i })), ticketTypes: (v.ticketTypes || []).map((t, i) => ({ name: t.name, description: t.description || null, price: v.isFree ? 0 : Number(t.price || 0), quantity: Number(t.quantity || 0), color: t.color || null, saleStartsAt: t.saleStartsAt || null, saleEndsAt: t.saleEndsAt || null, minPerOrder: Number(t.minPerOrder || 1), maxPerOrder: Number(t.maxPerOrder || 6), sortOrder: Number(t.sortOrder ?? i), serviceFee: 0, benefits: [] })), paymentConfig: { allowCard: ["PAYPHONE_CARD", "PAYPHONE_WALLET", "DATAFAST_WEB", "DEUNA_QR"].some((m) => methods.has(m)), allowTransfer: methods.has("TRANSFER"), allowCash: false, reserveMinutes: Number(v.paymentConfig.reserveMinutes || 15), taxRateId: v.paymentConfig.taxRateId || null, bankName: v.paymentConfig.bankName || null, accountNumber: v.paymentConfig.accountNumber || null, accountType: v.paymentConfig.accountType || null, accountHolder: v.paymentConfig.accountHolder || null, ruc: v.paymentConfig.ruc || null }, promotions: (v.promotions || []).filter((p) => p.code || p.value).map((p) => ({ code: String(p.code || "").toUpperCase(), name: String(p.code || "PROMO").toUpperCase(), description: null, discountType: p.discountType, value: Number(p.value || 0), startsAt: p.startsAt || `${v.date}T00:00`, endsAt: p.endsAt || null, usageLimit: Number(p.maxUses || 0), isActive: !!p.isActive })) }; }

  if ((isEdit && eventQuery.isLoading) || refs.isLoading) return <Card className="flex min-h-[320px] items-center justify-center"><div className="text-center"><Spinner size="lg" /><p className="mt-3 text-sm text-textMuted">Cargando formulario del evento...</p></div></Card>;

  return <div className="space-y-6"><div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.28em] text-primary">Panel Admin</p><h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">{isEdit ? "Editar evento" : "Nuevo evento"}</h1></div><Button type="button" variant="ghost" className="gap-2" onClick={() => navigate("/admin/eventos")}><ArrowLeft className="h-4 w-4" />Volver al listado</Button></div>{submitError ? <AlertBanner error={submitError} variant="error" /> : null}{eventQuery.error ? <AlertBanner error={eventQuery.error} variant="error" /> : null}<form className="grid gap-6 lg:grid-cols-[240px_1fr]" onSubmit={handleSubmit((v) => {
  if (duplicateWarning && !bypassWarning) {
    setPendingPayload(payload(v));
    setShowDuplicateModal(true);
    return;
  }
  save.mutate(payload(v));
})}><aside className="space-y-3">{TABS.map((key, index) => <button key={key} type="button" onClick={() => setTab(key)} className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition ${tab === key ? "bg-primary text-white shadow-soft" : "bg-white text-ink hover:bg-surface"}`}><span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${tab === key ? "bg-white/20" : "bg-surface text-primary"}`}>{index + 1}</span><span className="text-sm font-semibold">{TAB_LABELS[key]}</span></button>)}</aside><div className="space-y-6">
+{tab === "general" ? <Card className="space-y-5 p-6"><div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Tab 1</p><h2 className="mt-2 font-heading text-2xl font-bold uppercase text-ink">General</h2></div><Badge variant="info">Base del evento</Badge></div><div className="grid gap-5 lg:grid-cols-2"><Input label="Nombre" {...register("name")} error={errors.name?.message} />{duplicateWarning && !bypassWarning && (
  <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
    <span className="mt-0.5 text-base">⚠️</span>
    <div>
      <p className="font-semibold">Posible evento duplicado</p>
      <p className="mt-0.5 text-amber-700">
        Ya existe <strong>{duplicateWarning.name}</strong> el {" "}
        {new Date(duplicateWarning.date).toLocaleDateString("es-EC", { day: "numeric", month: "long", year: "numeric" })}.
        Si es un evento distinto, puedes continuar.
      </p>
      <button
        type="button"
        className="mt-2 text-xs font-bold underline"
        onClick={() => setBypassWarning(true)}
      >
        Es un evento diferente, continuar de todas formas
      </button>
    </div>
  </div>
)}<Input label="Slug" {...register("slug")} error={errors.slug?.message} onChange={(e) => { setSlugTouched(true); setValue("slug", slugify(e.target.value), { shouldValidate: true, shouldDirty: true }); }} /></div><Textarea label="Descripcion" rows={6} {...register("description")} error={errors.description?.message} /><div className="grid gap-5 lg:grid-cols-[1fr_280px]"><FileUpload label="Flyer del evento" mode="image" value={asset(values.imageUrl) || values.imageUrl || null} helperText="Sube el flyer principal. Maximo 5MB." error={upload.error?.message} onChange={(file) => upload.mutate(file)} /><div className="space-y-4 rounded-[24px] border border-borderSoft bg-surface p-4"><Select label="Status" options={STATUSES} {...register("status")} error={errors.status?.message} /><Input label="Edad minima" type="number" {...register("minAge")} placeholder="Opcional" /><label className="flex items-center justify-between rounded-2xl bg-white px-4 py-3"><span className="text-sm font-semibold text-ink">Evento destacado</span><input type="checkbox" {...register("isFeatured")} className="h-4 w-4 rounded border-borderSoft text-primary focus:ring-primary" /></label><label className="flex items-center justify-between rounded-2xl bg-white px-4 py-3"><span className="text-sm font-semibold text-ink">Evento gratuito</span><input type="checkbox" {...register("isFree")} className="h-4 w-4 rounded border-borderSoft text-primary focus:ring-primary" /></label></div></div></Card> : null}
+{tab === "venue" ? <Card className="space-y-5 p-6"><div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Tab 2</p><h2 className="mt-2 font-heading text-2xl font-bold uppercase text-ink">Lugar y Fechas</h2></div><Button type="button" variant="outline" className="gap-2" onClick={() => setVenueOpen(true)}><Plus className="h-4 w-4" />Nuevo venue</Button></div><div className="grid gap-5 lg:grid-cols-2"><Select label="Venue" options={venueOptions} {...register("venueId")} error={errors.venueId?.message} placeholder="Selecciona un venue" /><Input label="Texto alterno venue" {...register("venueText")} /><DatePicker label="Fecha principal" value={values.date} onChange={(e) => setValue("date", e.target.value, { shouldValidate: true })} error={errors.date?.message} /><Input label="Hora principal" type="time" {...register("time")} error={errors.time?.message} /></div><div className="space-y-4"><div className="flex items-center justify-between"><div><p className="font-semibold text-ink">Funciones / Schedules</p><p className="text-sm text-textMuted">Agrega todas las fechas y horas adicionales del evento.</p></div><Button type="button" variant="outline" className="gap-2" onClick={() => schedules.append(baseSchedule())}><Plus className="h-4 w-4" />Agregar funcion</Button></div>{schedules.fields.map((field, index) => <div key={field.id} className="grid gap-4 rounded-[24px] border border-borderSoft p-4 lg:grid-cols-2"><Input label="Descripcion corta" {...register(`schedules.${index}.label`)} /><div className="flex items-center justify-end">{schedules.fields.length > 1 ? <Button type="button" variant="ghost" className="gap-2 text-red-600" onClick={() => schedules.remove(index)}><Trash2 className="h-4 w-4" />Eliminar</Button> : null}</div><DatePicker label="Inicia" includeTime value={values.schedules?.[index]?.startAt} onChange={(e) => setValue(`schedules.${index}.startAt`, e.target.value, { shouldDirty: true })} /><DatePicker label="Finaliza" includeTime value={values.schedules?.[index]?.endAt} onChange={(e) => setValue(`schedules.${index}.endAt`, e.target.value, { shouldDirty: true })} /><div className="lg:col-span-2"><Textarea label="Notas de la funcion" rows={3} {...register(`schedules.${index}.description`)} /></div></div>)}</div></Card> : null}
+{tab === "taxonomy" ? <div className="space-y-5"><Card className="p-6"><p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Tab 3</p><h2 className="mt-2 font-heading text-2xl font-bold uppercase text-ink">Taxonomias</h2><p className="mt-2 text-sm text-textMuted">Selecciona categorias, ciudades, audiencia y tags del evento.</p></Card><div className="grid gap-5 xl:grid-cols-2"><MultiBox title="Categorias" terms={taxMap.category?.terms || []} selected={values.taxonomySelections?.category || []} onToggle={(id) => toggleTerm("category", id)} /><MultiBox title="Ciudades" terms={taxMap.city?.terms || []} selected={values.taxonomySelections?.city || []} onToggle={(id) => toggleTerm("city", id)} /><MultiBox title="Audiencia" terms={taxMap.audience?.terms || []} selected={values.taxonomySelections?.audience || []} onToggle={(id) => toggleTerm("audience", id)} /><MultiBox title="Tags" terms={taxMap.tag?.terms || []} selected={values.taxonomySelections?.tag || []} onToggle={(id) => toggleTerm("tag", id)} /></div></div> : null}
+{tab === "tickets" ? <Card className="space-y-5 p-6"><div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Tab 4</p><h2 className="mt-2 font-heading text-2xl font-bold uppercase text-ink">Entradas</h2></div><Button type="button" variant="outline" className="gap-2" onClick={() => tickets.append({ ...baseTicket(), sortOrder: tickets.fields.length })}><Plus className="h-4 w-4" />Agregar tipo de entrada</Button></div>{errors.ticketTypes?.message ? <AlertBanner variant="warning" showCode={false} message={errors.ticketTypes.message} /> : null}<div className="space-y-4">{tickets.fields.map((field, index) => <div key={field.id} className="grid gap-4 rounded-[24px] border border-borderSoft p-4 lg:grid-cols-4"><Input label="Nombre" {...register(`ticketTypes.${index}.name`)} error={errors.ticketTypes?.[index]?.name?.message} /><Input label="Precio" type="number" step="0.01" disabled={values.isFree} {...register(`ticketTypes.${index}.price`)} /><Input label="Cantidad" type="number" {...register(`ticketTypes.${index}.quantity`)} /><label className="space-y-2"><span className="text-sm font-semibold text-ink">Color</span><input type="color" {...register(`ticketTypes.${index}.color`)} className="h-12 w-full rounded-2xl border border-borderSoft bg-white px-2" /></label><DatePicker label="Venta inicia" includeTime value={values.ticketTypes?.[index]?.saleStartsAt} onChange={(e) => setValue(`ticketTypes.${index}.saleStartsAt`, e.target.value, { shouldDirty: true })} /><DatePicker label="Venta termina" includeTime value={values.ticketTypes?.[index]?.saleEndsAt} onChange={(e) => setValue(`ticketTypes.${index}.saleEndsAt`, e.target.value, { shouldDirty: true })} /><Input label="Min por orden" type="number" {...register(`ticketTypes.${index}.minPerOrder`)} /><Input label="Max por orden" type="number" {...register(`ticketTypes.${index}.maxPerOrder`)} /><Input label="Orden" type="number" {...register(`ticketTypes.${index}.sortOrder`)} /><div className="lg:col-span-3"><Textarea label="Descripcion" rows={3} {...register(`ticketTypes.${index}.description`)} /></div><div className="lg:col-span-4 flex justify-end">{tickets.fields.length > 1 ? <Button type="button" variant="ghost" className="gap-2 text-red-600" onClick={() => tickets.remove(index)}><Trash2 className="h-4 w-4" />Eliminar tipo</Button> : null}</div></div>)}</div></Card> : null}
+{tab === "payments" ? <Card className="space-y-5 p-6"><div><p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Tab 5</p><h2 className="mt-2 font-heading text-2xl font-bold uppercase text-ink">Pagos</h2><p className="mt-2 text-sm text-textMuted">Configura los metodos habilitados y la tasa tributaria del evento.</p></div><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{METHODS.map((method) => { const active = (values.paymentMethods || []).includes(method); return <button key={method} type="button" onClick={() => toggleMethod(method)} className={`rounded-[24px] border px-4 py-4 text-left transition ${active ? "border-primary bg-primary/8" : "border-borderSoft bg-white hover:border-primary/30"}`}><div className="flex items-center justify-between"><div><p className="font-semibold text-ink">{method}</p></div>{active ? <Check className="h-5 w-5 text-primary" /> : null}</div></button>; })}</div><div className="grid gap-5 lg:grid-cols-2"><Select label="Tasa de impuesto" options={taxOptions} {...register("paymentConfig.taxRateId")} placeholder="Selecciona la tasa" /><Input label="Minutos de reserva" type="number" {...register("paymentConfig.reserveMinutes")} /></div>{(values.paymentMethods || []).includes("TRANSFER") ? <div className="space-y-4 rounded-[24px] border border-amber-200 bg-amber-50/60 p-5"><div><p className="font-semibold text-ink">Datos bancarios para transferencia</p><p className="text-sm text-textMuted">TODO schema v2: persistir estos campos en EventPaymentConfig.</p></div><div className="grid gap-4 lg:grid-cols-2"><Input label="Banco" {...register("paymentConfig.bankName")} /><Input label="Numero de cuenta" {...register("paymentConfig.accountNumber")} /><Select label="Tipo de cuenta" options={[{ value: "AHORROS", label: "Ahorros" }, { value: "CORRIENTE", label: "Corriente" }]} {...register("paymentConfig.accountType")} /><Input label="Titular" {...register("paymentConfig.accountHolder")} /><Input label="RUC" {...register("paymentConfig.ruc")} /></div></div> : null}</Card> : null}
+{tab === "promotions" ? <Card className="space-y-5 p-6"><div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Tab 6</p><h2 className="mt-2 font-heading text-2xl font-bold uppercase text-ink">Promociones</h2></div><Button type="button" variant="outline" className="gap-2" onClick={() => promotions.append(basePromo())}><Plus className="h-4 w-4" />Agregar promocion</Button></div><div className="space-y-4">{promotions.fields.map((field, index) => <div key={field.id} className="grid gap-4 rounded-[24px] border border-borderSoft p-4 lg:grid-cols-3"><Input label="Codigo" {...register(`promotions.${index}.code`)} onChange={(e) => setValue(`promotions.${index}.code`, e.target.value.toUpperCase(), { shouldDirty: true })} /><Select label="Tipo" options={[{ value: "PERCENTAGE", label: "Porcentaje" }, { value: "FIXED", label: "Valor fijo" }]} {...register(`promotions.${index}.discountType`)} /><Input label="Valor" type="number" step="0.01" {...register(`promotions.${index}.value`)} /><DatePicker label="Inicia" includeTime value={values.promotions?.[index]?.startsAt} onChange={(e) => setValue(`promotions.${index}.startsAt`, e.target.value, { shouldDirty: true })} /><DatePicker label="Termina" includeTime value={values.promotions?.[index]?.endsAt} onChange={(e) => setValue(`promotions.${index}.endsAt`, e.target.value, { shouldDirty: true })} /><Input label="Usos maximos" type="number" {...register(`promotions.${index}.maxUses`)} /><label className="flex items-center justify-between rounded-2xl bg-surface px-4 py-3 lg:col-span-2"><span className="text-sm font-semibold text-ink">Promocion activa</span><input type="checkbox" {...register(`promotions.${index}.isActive`)} className="h-4 w-4 rounded border-borderSoft text-primary focus:ring-primary" /></label><div className="flex justify-end">{promotions.fields.length > 1 ? <Button type="button" variant="ghost" className="gap-2 text-red-600" onClick={() => promotions.remove(index)}><Trash2 className="h-4 w-4" />Eliminar promo</Button> : null}</div></div>)}</div></Card> : null}
+<div className="flex flex-col gap-3 border-t border-borderSoft pt-4 sm:flex-row sm:justify-between"><Button type="button" variant="ghost" className="gap-2" disabled={currentIndex === 0} onClick={() => TABS[currentIndex - 1] && setTab(TABS[currentIndex - 1])}><ArrowLeft className="h-4 w-4" />Anterior</Button><div className="flex gap-3">{currentIndex < TABS.length - 1 ? <Button type="button" className="gap-2" onClick={nextTab}>Siguiente<ArrowRight className="h-4 w-4" /></Button> : <Button type="submit" className="gap-2" loading={save.isPending}><Sparkles className="h-4 w-4" />{isEdit ? "Guardar cambios" : "Crear evento"}</Button>}</div></div></div></form>{showDuplicateModal && (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
    <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
      <h3 className="font-heading text-xl font-extrabold text-ink">Crear evento de todas formas?</h3>
      <p className="mt-3 text-sm text-slate-600">
        Ya existe <strong>{duplicateWarning?.name}</strong> con fecha y venue similares. Confirmas que este es un evento diferente?
      </p>
      <div className="mt-6 flex gap-3">
        <button
          type="button"
          className="flex-1 rounded-xl border border-borderSoft py-3 text-sm font-bold"
          onClick={() => { setShowDuplicateModal(false); setPendingPayload(null); }}
        >
          Cancelar
        </button>
        <button
          type="button"
          className="flex-1 rounded-xl bg-primary py-3 text-sm font-bold text-white"
          onClick={() => {
            setShowDuplicateModal(false);
            setBypassWarning(true);
            save.mutate(pendingPayload);
          }}
        >
          Si, crear evento
        </button>
      </div>
    </div>
  </div>
)}<Modal isOpen={venueOpen} title="Nuevo venue" onClose={() => setVenueOpen(false)} footer={<div className="flex justify-end gap-3"><Button variant="ghost" onClick={() => setVenueOpen(false)}>Cancelar</Button><Button onClick={saveVenue} loading={createVenue.isPending}>Guardar venue</Button></div>}><div className="grid gap-4 lg:grid-cols-2"><Input label="Nombre" value={venueForm.name} onChange={(e) => setVenueForm((c) => ({ ...c, name: e.target.value }))} /><Select label="Ciudad" value={venueForm.city} onChange={(e) => setVenueForm((c) => ({ ...c, city: e.target.value }))} options={cityOptions} placeholder="Selecciona ciudad" /><div className="lg:col-span-2"><Input label="Direccion" value={venueForm.address} onChange={(e) => setVenueForm((c) => ({ ...c, address: e.target.value }))} /></div><Input label="Capacidad" type="number" value={venueForm.capacity} onChange={(e) => setVenueForm((c) => ({ ...c, capacity: e.target.value }))} /><Input label="Google Maps URL" value={venueForm.googleMapsUrl} onChange={(e) => setVenueForm((c) => ({ ...c, googleMapsUrl: e.target.value }))} /></div></Modal></div>;
}

