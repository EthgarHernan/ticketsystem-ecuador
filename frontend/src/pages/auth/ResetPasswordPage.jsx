import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import apiClient from "../../lib/api";

const schema = z
  .object({
    token: z.string().min(1, "El token es obligatorio."),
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

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [submitError, setSubmitError] = useState(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      token: searchParams.get("token") || "",
    },
  });

  async function onSubmit(values) {
    setSubmitError(null);

    try {
      await apiClient.post("/auth/reset-password", {
        token: values.token,
        newPassword: values.newPassword,
      });

      navigate("/login", { replace: true });
    } catch (error) {
      setSubmitError(error);
    }
  }

  return (
    <div className="min-h-screen bg-surface px-4 py-12">
      <div className="mx-auto max-w-lg">
        <Card className="p-8 md:p-10">
          <div className="mb-8 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Recuperacion</p>
            <h1 className="mt-3 font-heading text-3xl font-extrabold uppercase text-ink">Restablecer contrasena</h1>
            <p className="mt-3 text-sm text-textMuted">Ingresa el token y define tu nueva contrasena.</p>
          </div>

          {submitError ? <AlertBanner error={submitError} variant="error" className="mb-6" /> : null}

          <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
            <Input label="Token de recuperacion" error={errors.token?.message} {...register("token")} />
            <Input label="Nueva contrasena" type="password" error={errors.newPassword?.message} {...register("newPassword")} />
            <Input label="Confirmar nueva contrasena" type="password" error={errors.confirmPassword?.message} {...register("confirmPassword")} />
            <Button type="submit" className="w-full" loading={isSubmitting}>
              <KeyRound className="h-4 w-4" />
              Actualizar contrasena
            </Button>
          </form>

          <div className="mt-6 text-center text-sm text-textMuted">
            <Link to="/login" className="font-semibold text-primary">Volver a iniciar sesion</Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
