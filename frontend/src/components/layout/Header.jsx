import { useState } from "react";
import { CalendarDays, MapPin, Menu, ShoppingBag, X } from "lucide-react";
import { Link, NavLink, useNavigate } from "react-router-dom";

import { useAuth } from "../../hooks/useAuth";
import { useCart } from "../../hooks/useCart";

const navItems = [
  { label: "Conciertos", href: "/eventos/conciertos" },
  { label: "Teatro", href: "/eventos/teatro" },
  { label: "Seminarios", href: "/eventos/seminarios" },
  { label: "Otros", href: "/eventos/otros" },
  { label: "Ciudad", href: "/eventos/todos" },
  { label: "Fecha", href: "/eventos/todos" },
];

function Header() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { isAuthenticated, logout } = useAuth();
  const { itemCount } = useCart();

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-bgDark shadow-soft backdrop-blur">
      <div className="page-shell flex h-20 items-center justify-between gap-6 text-white">
        <Link to="/" className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-primary text-sm font-black">TS</span>
          <div>
            <p className="font-heading text-2xl font-extrabold tracking-[0.22em]">TICKETSYSTEM</p>
            <p className="text-[10px] uppercase tracking-[0.24em] text-white/45">Boletos y experiencias</p>
          </div>
        </Link>

        <nav className="hidden items-center gap-5 lg:flex">
          {navItems.map((item) => (
            <NavLink
              key={item.label}
              to={item.href}
              className={({ isActive }) => `text-xs font-bold uppercase tracking-[0.18em] ${isActive ? "text-white" : "text-white/65 hover:text-white"}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-4 lg:flex">
          <button className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-white/65 hover:text-white" onClick={() => navigate("/mis-tickets")}>
            Historial de reservas <ShoppingBag size={16} /> {itemCount ? `(${itemCount})` : ""}
          </button>
          {isAuthenticated ? (
            <button className="text-xs font-bold uppercase tracking-[0.18em] text-white/65 hover:text-white" onClick={logout}>Cerrar sesion</button>
          ) : (
            <>
              <Link to="/login" className="text-xs font-bold uppercase tracking-[0.18em] text-white/65 hover:text-white">Iniciar sesion</Link>
              <Link to="/registro" className="text-xs font-bold uppercase tracking-[0.18em] text-white/65 hover:text-white">Registrarme</Link>
            </>
          )}
        </div>

        <button className="lg:hidden" onClick={() => setOpen((value) => !value)}>
          {open ? <X /> : <Menu />}
        </button>
      </div>

      {open ? (
        <div className="border-t border-white/10 bg-bgDark px-4 py-4 lg:hidden">
          <div className="space-y-4 text-white">
            {navItems.map((item) => (
              <NavLink key={item.label} to={item.href} className="block text-sm font-bold uppercase tracking-[0.18em] text-white/70" onClick={() => setOpen(false)}>
                {item.label}
              </NavLink>
            ))}
            <button className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.18em] text-white/70" onClick={() => { navigate("/eventos/todos"); setOpen(false); }}>
              <MapPin size={16} /> Ver por ciudad
            </button>
            <button className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.18em] text-white/70" onClick={() => { navigate("/eventos/todos"); setOpen(false); }}>
              <CalendarDays size={16} /> Ver por fecha
            </button>
            <NavLink to="/login" className="block text-sm font-bold uppercase tracking-[0.18em] text-white/70" onClick={() => setOpen(false)}>Iniciar sesion</NavLink>
            <NavLink to="/registro" className="block text-sm font-bold uppercase tracking-[0.18em] text-white/70" onClick={() => setOpen(false)}>Registrarme</NavLink>
          </div>
        </div>
      ) : null}
    </header>
  );
}

export default Header;

