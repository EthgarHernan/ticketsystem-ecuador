import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import { useAuth } from "../../hooks/useAuth";
import { useTheme } from "../../hooks/useTheme";

const loginSchema = z.object({
  email: z.string().email("Ingresa un correo valido."),
  password: z.string().min(1, "La contrasena es obligatoria."),
});

function BrandHeader() {
  const theme = useTheme();

  return (
    <div className="mb-8 text-center">
      {theme.logoUrl ? (
        <img src={theme.logoUrl} alt={theme.companyName} className="mx-auto mb-4 h-20 w-auto object-contain" />
      ) : (
        <p className="font-heading text-3xl font-extrabold uppercase tracking-[0.2em] text-white">{theme.companyName || "TicketSystem"}</p>
      )}
      <h1 className="mt-5 font-heading text-3xl font-extrabold uppercase text-white">Iniciar Sesion</h1>
      <p className="mt-3 text-sm text-white/65">Accede con tu cuenta para continuar.</p>
    </div>
  );
}

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "admin@tudominio.com",
      password: "CambiarAhora123!",
    },
  });

  async function onSubmit(values) {
    setSubmitError(null);

    try {
      const data = await login(values.email, values.password);

      if (data.requiresPasswordChange) {
        navigate("/change-password", { replace: true });
        return;
      }

      navigate(data.redirectTo || "/admin", { replace: true });
    } catch (error) {
      setSubmitError(error);
    }
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,#2b173f_0%,#12090a_35%,#0d0d0d_100%)] px-4 py-12 text-white">
      <div className="mx-auto flex min-h-[calc(100vh-6rem)] max-w-md items-center">
        <Card className="w-full border border-white/10 bg-white/8 p-8 text-white shadow-ticket backdrop-blur md:p-10">
          <BrandHeader />

          {submitError ? <AlertBanner error={submitError} variant="error" className="mb-6" /> : null}

          <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
            <Input
              label="Correo electronico"
              type="email"
              placeholder="admin@tudominio.com"
              error={errors.email?.message}
              className="border-white/15 bg-white text-ink"
              {...register("email")}
            />

            <div className="relative">
              <Input
                label="Contrasena"
                type={showPassword ? "text" : "password"}
                placeholder="Tu contrasena"
                error={errors.password?.message}
                className="border-white/15 bg-white pr-12 text-ink"
                {...register("password")}
              />
              <button
                type="button"
                className="absolute right-4 top-[3.35rem] text-textMuted transition hover:text-primary"
                onClick={() => setShowPassword((current) => !current)}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <Button type="submit" className="w-full" loading={isSubmitting}>
              <LockKeyhole className="h-4 w-4" />
              Ingresar
            </Button>
          </form>

          <div className="mt-6 flex items-center justify-between text-sm text-white/70">
            <Link to="/forgot-password" className="inline-flex items-center gap-2 font-medium text-white transition hover:text-secondary">
              <Mail className="h-4 w-4" />
              Olvidaste tu contrasena?
            </Link>
            <Link to="/" className="font-medium text-white transition hover:text-secondary">Volver al inicio</Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
