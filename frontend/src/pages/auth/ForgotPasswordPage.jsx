import { zodResolver } from "@hookform/resolvers/zod";
import { Mail } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import apiClient from "../../lib/api";

const schema = z.object({
  email: z.string().email("Ingresa un correo valido."),
});

export default function ForgotPasswordPage() {
  const [submitError, setSubmitError] = useState(null);
  const [submitted, setSubmitted] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
  });

  async function onSubmit(values) {
    setSubmitError(null);
    setSubmitted(false);

    try {
      await apiClient.post("/auth/forgot-password", values);
      setSubmitted(true);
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
            <h1 className="mt-3 font-heading text-3xl font-extrabold uppercase text-ink">Olvidaste tu contrasena?</h1>
            <p className="mt-3 text-sm text-textMuted">Te enviaremos instrucciones al correo registrado.</p>
          </div>

          {submitError ? <AlertBanner error={submitError} variant="error" className="mb-6" /> : null}
          {submitted ? (
            <AlertBanner
              variant="success"
              title="Solicitud enviada"
              message="Si el correo existe en el sistema, recibiras instrucciones para restablecer tu acceso."
              showCode={false}
              className="mb-6"
            />
          ) : null}

          <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
            <Input label="Correo electronico" type="email" error={errors.email?.message} {...register("email")} />
            <Button type="submit" className="w-full" loading={isSubmitting}>
              <Mail className="h-4 w-4" />
              Enviar instrucciones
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
