function Footer() {
  const links = [
    "Vende con Nosotros",
    "Puntos de Venta",
    "Ticket Seguro",
    "Quienes Somos",
    "Terminos",
    "Contactanos",
  ];

  return (
    <footer className="bg-bgDark py-16 text-white">
      <div className="page-shell grid gap-10 md:grid-cols-[1.1fr_0.9fr_0.7fr]">
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-primary text-sm font-black">TS</span>
            <div>
              <p className="font-heading text-2xl font-extrabold tracking-[0.22em]">TICKETSYSTEM</p>
              <p className="text-[10px] uppercase tracking-[0.24em] text-white/45">Compra online, ventanilla y validacion</p>
            </div>
          </div>
          <p className="max-w-md text-sm leading-7 text-white/65">Plataforma integral de venta de boletos inspirada en experiencias de alta conversion para conciertos, teatro, seminarios y eventos especiales en Ecuador.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {links.map((link) => (
            <p key={link} className="text-sm uppercase tracking-[0.16em] text-white/70">{link}</p>
          ))}
        </div>
        <div className="space-y-3 text-sm uppercase tracking-[0.16em] text-white/70">
          <p>Instagram</p>
          <p>Facebook</p>
          <p>TikTok</p>
          <p>X / Twitter</p>
          <p className="pt-5 text-white/40">© 2026 TicketSystem Ecuador</p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
