import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import { useAuth } from "../../hooks/useAuth";
import { useTheme } from "../../hooks/useTheme";

const registerSchema = z
  .object({
    firstName: z.string().min(2, "Ingresa tu nombre."),
    lastName: z.string().min(2, "Ingresa tu apellido."),
    email: z.string().email("Ingresa un correo valido."),
    phone: z.string().min(10, "Ingresa un telefono valido de al menos 10 digitos."),
    idType: z.enum(["CEDULA", "PASSPORT", "RUC_NATURAL"]),
    idNumber: z.string().min(5, "Ingresa un numero de identificacion valido."),
    password: z
      .string()
      .min(8, "La contrasena debe tener al menos 8 caracteres.")
      .regex(/(?=.*[A-Z])(?=.*\d)/, "Incluye al menos una mayuscula y un numero."),
    confirmPassword: z.string().min(1, "Confirma tu contrasena."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Las contrasenas no coinciden.",
  });

const idTypeOptions = [
  { value: "CEDULA", label: "Cedula" },
  { value: "PASSPORT", label: "Pasaporte" },
  { value: "RUC_NATURAL", label: "RUC persona natural" },
];

function BrandBlock() {
  const theme = useTheme();

  return (
    <div className="mb-8 text-center">
      {theme.logoUrl ? (
        <img src={theme.logoUrl} alt={theme.companyName} className="mx-auto mb-4 h-20 w-auto object-contain" />
      ) : (
        <p className="font-heading text-3xl font-extrabold uppercase tracking-[0.22em] text-white">{theme.companyName || "TicketSystem"}</p>
      )}
      <h1 className="mt-5 font-heading text-3xl font-extrabold uppercase text-white">Crea tu cuenta</h1>
      <p className="mt-3 text-sm text-white/70">Registrate para comprar, gestionar y descargar tus boletos.</p>
    </div>
  );
}

export default function RegisterPage() {
  const navigate = useNavigate();
  const { register: registerUser } = useAuth();
  const [submitError, setSubmitError] = useState(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      idType: "CEDULA",
      idNumber: "",
      password: "",
      confirmPassword: "",
    },
  });

  const registerMutation = useMutation({
    mutationFn: async (values) => {
      const payload = {
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email,
        phone: values.phone,
        idType: values.idType,
        idNumber: values.idNumber,
        password: values.password,
        confirmPassword: values.confirmPassword,
      };

      return registerUser(payload);
    },
    onSuccess: () => {
      toast.success("Bienvenido. Tu cuenta fue creada correctamente.");
      navigate("/eventos", { replace: true });
    },
    onError: (error) => setSubmitError(error),
  });

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,#2b173f_0%,#12090a_35%,#0d0d0d_100%)] px-4 py-12 text-white">
      <div className="mx-auto flex min-h-[calc(100vh-6rem)] max-w-3xl items-center justify-center">
        <Card className="w-full border border-white/10 bg-white/8 p-8 text-white shadow-ticket backdrop-blur md:p-10">
          <BrandBlock />

          {submitError ? <AlertBanner error={submitError} className="mb-6" /> : null}

          <form
            className="grid gap-5 md:grid-cols-2"
            onSubmit={handleSubmit((values) => {
              setSubmitError(null);
              registerMutation.mutate(values);
            })}
          >
            <Input label="Nombre" error={errors.firstName?.message} className="border-white/15 bg-white text-ink" {...register("firstName")} />
            <Input label="Apellido" error={errors.lastName?.message} className="border-white/15 bg-white text-ink" {...register("lastName")} />
            <Input label="Correo electronico" type="email" error={errors.email?.message} className="border-white/15 bg-white text-ink md:col-span-2" {...register("email")} />
            <Input label="Telefono" type="tel" error={errors.phone?.message} className="border-white/15 bg-white text-ink" {...register("phone")} />
            <Select label="Tipo de identificacion" options={idTypeOptions} error={errors.idType?.message} className="border-white/15 bg-white text-ink" {...register("idType")} />
            <Input label="Numero de identificacion" error={errors.idNumber?.message} className="border-white/15 bg-white text-ink md:col-span-2" {...register("idNumber")} />
            <Input label="Contrasena" type="password" error={errors.password?.message} className="border-white/15 bg-white text-ink" {...register("password")} />
            <Input label="Confirmar contrasena" type="password" error={errors.confirmPassword?.message} className="border-white/15 bg-white text-ink" {...register("confirmPassword")} />

            <div className="md:col-span-2">
              <Button type="submit" className="w-full" loading={registerMutation.isPending}>
                <UserPlus className="h-4 w-4" />
                Crear cuenta
              </Button>
            </div>
          </form>

          <p className="mt-6 text-center text-sm text-white/70">
            Ya tienes cuenta?{" "}
            <Link to="/login" className="font-semibold text-white transition hover:text-secondary">
              Inicia sesion aqui
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
