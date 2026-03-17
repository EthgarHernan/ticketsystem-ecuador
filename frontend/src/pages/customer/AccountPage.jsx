import { zodResolver } from "@hookform/resolvers/zod";
import { Lock, Save } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "react-hot-toast";

import { AlertBanner } from "../../components/ui/AlertBanner";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import Spinner from "../../components/ui/Spinner";
import { get, post, put } from "../../lib/api";

const profileSchema = z.object({
  firstName: z.string().min(1, "Ingresa tu nombre."),
  lastName: z.string().min(1, "Ingresa tu apellido."),
  phone: z.string().min(7, "Ingresa un telefono valido."),
  phoneIsWhatsapp: z.boolean().optional(),
  birthDate: z.string().optional().nullable(),
  gender: z.string().optional().nullable(),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Ingresa tu contrasena actual."),
    newPassword: z.string().min(8, "Minimo 8 caracteres.").regex(/^(?=.*[A-Z])(?=.*\d).+$/, "Debe incluir una mayuscula y un numero."),
    confirmPassword: z.string().min(1, "Confirma la nueva contrasena."),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Las contrasenas no coinciden.",
  });

export default function AccountPage() {
  const profileQuery = useQuery({ queryKey: ["customer-profile"], queryFn: () => get("/customer/profile") });

  const profileForm = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      phone: "",
      phoneIsWhatsapp: false,
      birthDate: "",
      gender: "",
    },
  });

  const passwordForm = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  useEffect(() => {
    const party = profileQuery.data?.party;
    if (!party) return;

    profileForm.reset({
      firstName: party.person?.firstName || "",
      lastName: party.person?.lastName || "",
      phone: party.phone || "",
      phoneIsWhatsapp: Boolean(party.phoneIsWhatsapp),
      birthDate: party.person?.birthDate ? new Date(party.person.birthDate).toISOString().slice(0, 10) : "",
      gender: party.person?.gender || "",
    });
  }, [profileQuery.data, profileForm]);

  const saveProfile = useMutation({
    mutationFn: (values) => put("/customer/profile", {
      firstName: values.firstName,
      lastName: values.lastName,
      phone: values.phone,
      phoneIsWhatsapp: values.phoneIsWhatsapp,
      birthDate: values.birthDate || null,
      gender: values.gender || null,
    }),
    onSuccess: () => {
      toast.success("Perfil actualizado correctamente");
      profileQuery.refetch();
    },
  });

  const changePassword = useMutation({
    mutationFn: (values) => post("/auth/change-password", {
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
    }),
    onSuccess: () => {
      toast.success("Contrasena actualizada");
      passwordForm.reset();
    },
  });

  if (profileQuery.isLoading) {
    return <div className="flex min-h-[40vh] items-center justify-center"><Spinner size="lg" /></div>;
  }

  if (profileQuery.error) {
    return <AlertBanner error={profileQuery.error} />;
  }

  const party = profileQuery.data?.party;
  const customerProfile = profileQuery.data?.customerProfile;
  const isIdentityLocked = false; // TODO: backend no expone bandera de identificacion verificada aun.

  return (
    <div className="space-y-6">
      <Card className="p-6 md:p-8">
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Mi perfil</p>
          <h1 className="mt-2 text-3xl font-black text-ink">Datos personales</h1>
        </div>

        <form className="grid gap-4 md:grid-cols-2" onSubmit={profileForm.handleSubmit((values) => saveProfile.mutate(values))}>
          <Input label="Nombres" disabled={isIdentityLocked} error={profileForm.formState.errors.firstName?.message} {...profileForm.register("firstName")} />
          <Input label="Apellidos" disabled={isIdentityLocked} error={profileForm.formState.errors.lastName?.message} {...profileForm.register("lastName")} />
          <Input label="Email" value={party?.email || ""} disabled helperText="El email no se puede cambiar aqui." />
          <Input label="Telefono" error={profileForm.formState.errors.phone?.message} {...profileForm.register("phone")} />
          <div className="md:col-span-2">
            <label className="inline-flex items-center gap-3 text-sm font-semibold text-ink">
              <input type="checkbox" className="h-4 w-4 rounded border-borderSoft text-primary focus:ring-primary" {...profileForm.register("phoneIsWhatsapp")} />
              Este numero recibe WhatsApp
            </label>
          </div>
          <Input label="Fecha de nacimiento" type="date" {...profileForm.register("birthDate")} />
          <Select
            label="Genero"
            options={[
              { label: "Selecciona una opcion", value: "" },
              { label: "Masculino", value: "MALE" },
              { label: "Femenino", value: "FEMALE" },
              { label: "Otro", value: "OTHER" },
              { label: "Prefiero no decirlo", value: "PREFER_NOT_TO_SAY" },
            ]}
            {...profileForm.register("gender")}
          />
          {party?.person?.idType ? (
            <div className="md:col-span-2 rounded-2xl border border-borderSoft bg-surface p-4 text-sm text-textMuted">
              <p className="font-semibold text-ink">Documento registrado</p>
              <p className="mt-1">{party.person.idType}{isIdentityLocked ? <span className="ml-2 inline-flex items-center gap-1 text-primary"><Lock className="h-3.5 w-3.5" /> Verificado</span> : null}</p>
            </div>
          ) : null}
          <div className="md:col-span-2 flex justify-end">
            <Button type="submit" loading={saveProfile.isPending}><Save className="h-4 w-4" />Guardar cambios</Button>
          </div>
        </form>
      </Card>

      <Card className="p-6 md:p-8">
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Seguridad</p>
          <h2 className="mt-2 text-2xl font-black text-ink">Cambio de contrasena</h2>
        </div>

        {changePassword.error ? <AlertBanner error={changePassword.error} className="mb-4" /> : null}

        <form className="grid gap-4 md:grid-cols-2" onSubmit={passwordForm.handleSubmit((values) => changePassword.mutate(values))}>
          <Input label="Contrasena actual" type="password" error={passwordForm.formState.errors.currentPassword?.message} {...passwordForm.register("currentPassword")} />
          <div className="hidden md:block" />
          <Input label="Nueva contrasena" type="password" error={passwordForm.formState.errors.newPassword?.message} helperText="Minimo 8 caracteres, una mayuscula y un numero." {...passwordForm.register("newPassword")} />
          <Input label="Confirmar nueva contrasena" type="password" error={passwordForm.formState.errors.confirmPassword?.message} {...passwordForm.register("confirmPassword")} />
          <div className="md:col-span-2 flex justify-end">
            <Button type="submit" loading={changePassword.isPending}>Cambiar contrasena</Button>
          </div>
        </form>
      </Card>

      {customerProfile ? (
        <Card className="p-6">
          <h3 className="text-lg font-black text-ink">Resumen de tu cuenta</h3>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl bg-surface p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-textMuted">Ordenes</p>
              <p className="mt-2 text-2xl font-black text-ink">{profileQuery.data?.stats?.totalOrders || 0}</p>
            </div>
            <div className="rounded-2xl bg-surface p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-textMuted">Total gastado</p>
              <p className="mt-2 text-2xl font-black text-ink">${Number(profileQuery.data?.stats?.totalSpent || 0).toFixed(2)}</p>
            </div>
            <div className="rounded-2xl bg-surface p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-textMuted">Ultima compra</p>
              <p className="mt-2 text-sm font-semibold text-ink">{profileQuery.data?.stats?.lastPurchaseAt ? new Date(profileQuery.data.stats.lastPurchaseAt).toLocaleString("es-EC") : "Sin compras"}</p>
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
