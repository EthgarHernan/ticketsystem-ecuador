import { zodResolver } from "@hookform/resolvers/zod";
import { LockKeyhole } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import { useAuth } from "../../hooks/useAuth";
import { getRoles } from "../../lib/auth";
import apiClient from "../../lib/api";

const schema = z
  .object({
    currentPassword: z.string().min(1, "Ingresa tu contrasena actual."),
    newPassword: z
      .string()
      .min(8, "La nueva contrasena debe tener minimo 8 caracteres.")
      .regex(/^(?=.*[A-Z])(?=.*\d).+$/, "Debe incluir al menos una mayuscula y un numero."),
    confirmPassword: z.string().min(1, "Confirma la nueva contrasena."),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Las contrasenas no coinciden.",
  });

function resolveRedirectByRole() {
  const firstRole = getRoles()[0];

  if (["SUPER_ADMIN", "ADMIN"].includes(firstRole)) return "/admin";
  if (firstRole === "ACCOUNTING") return "/accounting";
  if (firstRole === "BOX_OFFICE_MGR") return "/box-office";
  if (firstRole === "CASHIER") return "/cashier";
  if (firstRole === "VALIDATOR") return "/scanner";
  if (firstRole === "CUSTOMER") return "/mi-cuenta";
  return "/admin";
}

export default function ChangePasswordPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [submitError, setSubmitError] = useState(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
  });

  useEffect(() => {
    if (!isAuthenticated) {
      navigate("/login", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  async function onSubmit(values) {
    setSubmitError(null);

    try {
      await apiClient.post("/auth/change-password", {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });

      navigate(resolveRedirectByRole(), { replace: true });
    } catch (error) {
      setSubmitError(error);
    }
  }

  return (
    <div className="min-h-screen bg-surface px-4 py-12">
      <div className="mx-auto max-w-lg">
        <Card className="p-8 md:p-10">
          <div className="mb-8 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Seguridad</p>
            <h1 className="mt-3 font-heading text-3xl font-extrabold uppercase text-ink">Cambiar contrasena</h1>
            <p className="mt-3 text-sm text-textMuted">Actualiza tu acceso antes de continuar.</p>
          </div>

          {submitError ? <AlertBanner error={submitError} variant="error" className="mb-6" /> : null}

          <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
            <Input label="Contrasena actual" type="password" error={errors.currentPassword?.message} {...register("currentPassword")} />
            <Input label="Nueva contrasena" type="password" error={errors.newPassword?.message} {...register("newPassword")} />
            <Input label="Confirmar nueva contrasena" type="password" error={errors.confirmPassword?.message} {...register("confirmPassword")} />

            <Button type="submit" className="w-full" loading={isSubmitting}>
              <LockKeyhole className="h-4 w-4" />
              Guardar nueva contrasena
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
