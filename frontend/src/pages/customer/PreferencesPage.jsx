import { useMemo } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "react-hot-toast";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Badge } from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Spinner from "../../components/ui/Spinner";
import { get, put } from "../../lib/api";

export default function PreferencesPage() {
  const profileQuery = useQuery({ queryKey: ["customer-profile-preferences"], queryFn: () => get("/customer/profile") });
  const taxonomiesQuery = useQuery({ queryKey: ["taxonomies-customer"], queryFn: () => get("/taxonomies") });

  const categories = useMemo(() => {
    const list = taxonomiesQuery.data?.data || taxonomiesQuery.data || [];
    return list.find((taxonomy) => taxonomy.slug === "category")?.terms || [];
  }, [taxonomiesQuery.data]);

  const party = profileQuery.data?.party;
  const customerProfile = profileQuery.data?.customerProfile;
  const favoriteCategories = customerProfile?.favoriteCategories || [];
  const receiveRecommendations = customerProfile?.receiveRecommendations ?? true;
  const receivePresaleAlerts = customerProfile?.receivePresaleAlerts ?? true;
  const receiveBirthdayOffers = customerProfile?.receiveBirthdayOffers ?? true;
  const whatsappEnabled = (customerProfile?.notificationPreference || "EMAIL_ONLY") === "EMAIL_AND_WHATSAPP";

  const savePreferences = useMutation({
    mutationFn: (payload) => put("/customer/preferences", payload),
    onSuccess: () => {
      toast.success("Preferencias actualizadas");
      profileQuery.refetch();
    },
  });

  function saveState(overrides = {}) {
    savePreferences.mutate({
      favoriteCategories: overrides.favoriteCategories ?? favoriteCategories,
      favoriteCities: customerProfile?.favoriteCities || [],
      receiveRecommendations: overrides.receiveRecommendations ?? receiveRecommendations,
      receivePresaleAlerts: overrides.receivePresaleAlerts ?? receivePresaleAlerts,
      receiveBirthdayOffers: overrides.receiveBirthdayOffers ?? receiveBirthdayOffers,
      notificationPreference: (overrides.whatsappEnabled ?? whatsappEnabled) ? "EMAIL_AND_WHATSAPP" : "EMAIL_ONLY",
      whatsappNumber: (overrides.whatsappEnabled ?? whatsappEnabled) ? (customerProfile?.whatsappNumber || party?.phone || null) : null,
      smsNumber: customerProfile?.smsNumber || null,
    });
  }

  if (profileQuery.isLoading || taxonomiesQuery.isLoading) return <div className="flex min-h-[40vh] items-center justify-center"><Spinner size="lg" /></div>;
  if (profileQuery.error || taxonomiesQuery.error) return <AlertBanner error={profileQuery.error || taxonomiesQuery.error} />;

  return (
    <div className="space-y-6">
      <Card className="p-6 md:p-8">
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Preferencias</p>
          <h1 className="mt-2 text-3xl font-black text-ink">Notificaciones</h1>
        </div>
        <div className="space-y-4">
          <label className="flex items-center justify-between rounded-2xl border border-borderSoft p-4"><span className="font-semibold text-ink">Recibir emails de nuevos eventos</span><input type="checkbox" checked={receiveRecommendations} onChange={(event) => saveState({ receiveRecommendations: event.target.checked })} /></label>
          <label className="flex items-center justify-between rounded-2xl border border-borderSoft p-4"><span className="font-semibold text-ink">Recibir alertas de preventas</span><input type="checkbox" checked={receivePresaleAlerts} onChange={(event) => saveState({ receivePresaleAlerts: event.target.checked })} /></label>
          <label className="flex items-center justify-between rounded-2xl border border-borderSoft p-4"><span className="font-semibold text-ink">Recibir ofertas de cumpleanos</span><input type="checkbox" checked={receiveBirthdayOffers} onChange={(event) => saveState({ receiveBirthdayOffers: event.target.checked })} /></label>
          {party?.phone ? <label className="flex items-center justify-between rounded-2xl border border-borderSoft p-4"><span className="font-semibold text-ink">Notificaciones por WhatsApp</span><input type="checkbox" checked={whatsappEnabled} onChange={(event) => saveState({ whatsappEnabled: event.target.checked })} /></label> : null}
        </div>
      </Card>

      <Card className="p-6 md:p-8">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Intereses</p>
            <h2 className="mt-2 text-2xl font-black text-ink">Categorias favoritas</h2>
          </div>
          <Badge variant="info">Hasta 5</Badge>
        </div>
        <div className="flex flex-wrap gap-3">
          {categories.map((category) => {
            const active = favoriteCategories.includes(category.slug);
            const blocked = !active && favoriteCategories.length >= 5;
            return (
              <button
                key={category.id}
                type="button"
                disabled={blocked}
                onClick={() => {
                  const next = active ? favoriteCategories.filter((item) => item !== category.slug) : [...favoriteCategories, category.slug];
                  saveState({ favoriteCategories: next });
                }}
                className={["rounded-full border px-4 py-2 text-sm font-semibold transition", active ? "border-primary bg-primary text-white" : "border-borderSoft bg-white text-ink hover:border-primary hover:text-primary", blocked ? "cursor-not-allowed opacity-40" : ""].join(" ")}
              >
                {category.name}
              </button>
            );
          })}
        </div>
        <div className="mt-6 flex justify-end">
          <Button type="button" loading={savePreferences.isPending} onClick={() => saveState()}>Guardar preferencias</Button>
        </div>
      </Card>
    </div>
  );
}
