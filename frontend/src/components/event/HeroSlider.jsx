import { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { format, parseISO } from "date-fns";

import { Button } from "../ui/Button";

function HeroSlider({ events }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % events.length);
    }, 3000);

    return () => window.clearInterval(timer);
  }, [events.length]);

  const event = events[index];

  return (
    <section className="relative overflow-hidden bg-bgDark">
      <div className="absolute inset-0 bg-hero-fade" />
      <img src={event.imageUrl} alt={event.name} className="h-[72vh] w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/40 to-transparent" />
      <div className="page-shell absolute inset-x-0 bottom-0 top-0 flex flex-col justify-end gap-8 py-12 text-white md:py-20">
        <div className="max-w-2xl space-y-6">
          <p className="text-xs font-bold uppercase tracking-[0.35em] text-primary">Evento destacado</p>
          <h1 className="font-heading text-4xl font-extrabold uppercase leading-none md:text-6xl">{event.name}</h1>
          <div className="space-y-3 text-sm text-white/80 md:flex md:gap-6 md:space-y-0 md:text-base">
            <p className="flex items-center gap-2"><MapPin size={18} /> {event.city} · {event.venue}</p>
            <p className="flex items-center gap-2"><CalendarDays size={18} /> {format(parseISO(event.date), "dd MMM yyyy")} · {event.time}</p>
          </div>
          <p className="max-w-xl text-base leading-7 text-white/80 md:text-lg">{event.description}</p>
          <Link to={`/evento/${event.slug}`}><Button>Reservar ticket</Button></Link>
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="flex gap-2">
            {events.map((item, itemIndex) => (
              <button
                key={item.id}
                className={`h-2 rounded-full transition ${itemIndex === index ? "w-10 bg-white" : "w-2 bg-white/40"}`}
                onClick={() => setIndex(itemIndex)}
                aria-label={`Ir al slide ${itemIndex + 1}`}
              />
            ))}
          </div>
          <div className="flex gap-2">
            <button className="rounded-full border border-white/25 p-3 text-white" onClick={() => setIndex((index - 1 + events.length) % events.length)}><ChevronLeft size={18} /></button>
            <button className="rounded-full border border-white/25 p-3 text-white" onClick={() => setIndex((index + 1) % events.length)}><ChevronRight size={18} /></button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default HeroSlider;
