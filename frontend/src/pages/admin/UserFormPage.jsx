import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import { z } from "zod";
import toast from "react-hot-toast";

import { AlertBanner } from "../../components/ui/AlertBanner";
import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import Spinner from "../../components/ui/Spinner";
import { get, post, put } from "../../lib/api";

const schema = z.object({
  firstName: z.string().min(1, "Ingresa el nombre"),
  lastName: z.string().min(1, "Ingresa el apellido"),
  email: z.string().email("Email invalido"),
  idType: z.enum(["CEDULA", "PASSPORT", "RUC_NATURAL"]),
  idNumber: z.string().min(1, "Ingresa la identificacion"),
  phone: z.string().min(1, "Ingresa el telefono"),
  roleCode: z.string().min(1, "Selecciona un rol"),
  assignedRegister: z.string().optional(),
  jobTitle: z.string().optional(),
});

const defaultValues = {
  firstName: "",
  lastName: "",
  email: "",
  idType: "CEDULA",
  idNumber: "",
  phone: "",
  roleCode: "",
  assignedRegister: "",
  jobTitle: "",
};

export default function UserFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues,
  });

  const selectedRole = form.watch("roleCode");

  const rolesQuery = useQuery({
    queryKey: ["admin-roles"],
    queryFn: () => get("/admin/roles"),
  });

  const userQuery = useQuery({
    queryKey: ["admin-user", id],
    queryFn: () => get(`/admin/users/${id}`),
    enabled: isEdit,
  });

  const registersQuery = useQuery({
    queryKey: ["cash-registers", "user-form"],
    queryFn: () => get("/cashier/registers"),
    enabled: selectedRole === "CASHIER",
    retry: false,
  });

  const currentUser = useMemo(() => userQuery.data?.data || null, [userQuery.data]);

  useEffect(() => {
    if (!currentUser) return;

    form.reset({
      firstName: currentUser.person?.firstName || "",
      lastName: currentUser.person?.lastName || "",
      email: currentUser.email || "",
      idType: currentUser.person?.idType || "CEDULA",
      idNumber: currentUser.person?.idNumber || "",
      phone: currentUser.phone || "",
      roleCode: (currentUser.roles || [])[0] || "",
      assignedRegister: currentUser.employment?.assignedRegisters?.[0] || "",
      jobTitle: currentUser.employment?.jobTitle || "",
    });
  }, [currentUser, form]);

  const roleOptions = (rolesQuery.data?.data || [])
    .filter((role) => role.code !== "CUSTOMER")
    .map((role) => ({ value: role.code, label: role.name }));

  const registerOptions = registersQuery.data?.data?.length
    ? registersQuery.data.data.map((item) => ({ value: item.id, label: item.name }))
    : [
        { value: "Ventanilla 1", label: "Ventanilla 1" },
        { value: "Ventanilla 2", label: "Ventanilla 2" },
        { value: "VIP", label: "VIP" },
      ];

  const mutation = useMutation({
    mutationFn: async (values) => {
      const payload = {
        ...values,
        phoneIsWhatsapp: false,
        assignedRegisters: values.roleCode === "CASHIER" && values.assignedRegister ? [values.assignedRegister] : [],
        startDate: new Date().toISOString(),
        department: values.roleCode === "CASHIER" ? "Caja" : null,
        jobTitle: values.jobTitle || values.roleCode,
      };

      if (isEdit) {
        return put(`/admin/users/${id}`, payload);
      }

      return post("/admin/users", payload);
    },
    onSuccess: () => {
      toast.success(isEdit ? "Usuario actualizado correctamente" : "Usuario creado correctamente");
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      navigate("/admin/usuarios");
    },
    onError: (mutationError) => {
      toast.error(mutationError.message || "No se pudo guardar el usuario");
    },
  });

  if (isEdit && userQuery.isLoading) {
    return <div className="flex min-h-[40vh] items-center justify-center"><Spinner label="Cargando usuario" /></div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Panel Admin</p>
        <h1 className="mt-2 font-heading text-3xl font-extrabold uppercase text-ink">{isEdit ? "Editar usuario" : "Nuevo usuario"}</h1>
      </div>

      {mutation.error ? <AlertBanner error={mutation.error} /> : null}
      {!isEdit ? (
        <AlertBanner
          variant="info"
          title="Contrasena temporal"
          message="Se enviara una contrasena temporal al email del empleado. Debera cambiarla en su primer ingreso."
          showCode={false}
        />
      ) : null}

      <Card className="p-6">
        <form className="grid gap-4 md:grid-cols-2" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
          <Input label="Nombre" {...form.register("firstName")} error={form.formState.errors.firstName?.message} />
          <Input label="Apellido" {...form.register("lastName")} error={form.formState.errors.lastName?.message} />
          <Input label="Email" type="email" {...form.register("email")} error={form.formState.errors.email?.message} />
          <Input label="Telefono" {...form.register("phone")} error={form.formState.errors.phone?.message} />
          <Select label="Tipo de identificacion" {...form.register("idType")} error={form.formState.errors.idType?.message} options={[{ value: "CEDULA", label: "Cedula" }, { value: "PASSPORT", label: "Pasaporte" }, { value: "RUC_NATURAL", label: "RUC natural" }]} />
          <Input label="Numero de identificacion" {...form.register("idNumber")} error={form.formState.errors.idNumber?.message} />
          <Select label="Rol" {...form.register("roleCode")} error={form.formState.errors.roleCode?.message} options={roleOptions} />
          <Input label="Cargo" {...form.register("jobTitle")} helperText="Ejemplo: Cajero Ventanilla 1" />

          {selectedRole === "CASHIER" ? (
            <div className="md:col-span-2">
              <Select label="Ventanilla asignada" {...form.register("assignedRegister")} options={registerOptions} helperText={registersQuery.data?.data?.length ? undefined : "TODO: usando fallback local hasta consolidar el endpoint de ventanillas."} />
            </div>
          ) : null}

          <div className="flex justify-end gap-3 pt-4 md:col-span-2">
            <Button variant="ghost" onClick={() => navigate("/admin/usuarios")}>Cancelar</Button>
            <Button type="submit" loading={mutation.isPending}>Guardar usuario</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

