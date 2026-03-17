import { CalendarDays, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { format, parseISO } from "date-fns";

import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import Card from "../ui/Card";

function EventCard({ event, dark = false, ctaLabel = "Ver evento" }) {
  return (
    <Card dark={dark} className="group">
      <div className="relative aspect-[4/5] overflow-hidden">
        <img src={event.imageUrl} alt={event.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
        <div className="absolute left-4 top-4 flex gap-2">
          {event.soldOut ? <Badge variant="soldout">Agotado</Badge> : null}
          {!event.soldOut && event.presale ? <Badge variant="presale">Preventa</Badge> : null}
        </div>
      </div>
      <div className="space-y-4 p-5">
        <div>
          <p className={`mb-2 text-xs font-bold uppercase tracking-[0.18em] ${dark ? "text-primary" : "text-accent"}`}>{event.category}</p>
          <h3 className={`font-heading text-2xl font-extrabold uppercase leading-tight ${dark ? "text-white" : "text-ink"}`}>{event.name}</h3>
        </div>
        <div className={`space-y-2 text-sm ${dark ? "text-white/70" : "text-slate-500"}`}>
          <p className="flex items-center gap-2"><MapPin size={16} /> {event.city} · {event.venue}</p>
          <p className="flex items-center gap-2"><CalendarDays size={16} /> {format(parseISO(event.date), "dd MMM yyyy")} · {event.time}</p>
        </div>
        <Link to={`/evento/${event.slug}`}>
          <Button variant={dark ? "outline" : "primary"} className="w-full">{ctaLabel}</Button>
        </Link>
      </div>
    </Card>
  );
}

export default EventCard;
