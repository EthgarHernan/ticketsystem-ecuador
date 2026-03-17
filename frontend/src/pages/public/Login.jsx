import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { Button } from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { useAuth } from "../../hooks/useAuth";

function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const [form, setForm] = useState({ email: "cliente@demo.com", password: "Demo1234!" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      await login(form);
      navigate(location.state?.from?.pathname || "/mis-tickets", { replace: true });
    } catch (submissionError) {
      setError(submissionError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-surface px-4 py-12">
      <div className="mx-auto max-w-md">
        <Card className="p-8 md:p-10">
          <div className="mb-8 text-center">
            <p className="font-heading text-3xl font-extrabold tracking-[0.24em] text-primary">TICKETSYSTEM</p>
            <p className="mt-3 text-sm text-slate-500">Ingresa para revisar tus reservas y boletos.</p>
          </div>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <input className="ticket-input" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="Correo electronico" required />
            <input className="ticket-input" type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder="Contrasena" required />
            {error ? <p className="text-sm text-accent">{error}</p> : null}
            <Button type="submit" className="w-full">{submitting ? "Ingresando" : "Iniciar sesion"}</Button>
          </form>
          <div className="mt-6 rounded-[20px] bg-surface p-4 text-sm text-slate-500">
            <p className="font-semibold text-ink">Acceso demo</p>
            <p>cliente@demo.com / Demo1234!</p>
          </div>
          <p className="mt-6 text-center text-sm text-slate-500">No tienes cuenta? <Link to="/registro" className="font-semibold text-primary">Registrate</Link></p>
        </Card>
      </div>
    </div>
  );
}

export default Login;
