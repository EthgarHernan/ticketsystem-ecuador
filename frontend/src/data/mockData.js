import { format, parseISO } from "date-fns";

export const sponsorBanner = {
  title: "BANCO AUSPICIANTE OFICIAL",
  subtitle: "Financia tus entradas y vive cada show con beneficios exclusivos.",
  imageUrl:
    "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=1200&q=80",
};

export const newsletterBackground =
  "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1600&q=80";

export const mockEvents = [
  {
    id: "evt-1",
    slug: "monster-symphony-quito",
    name: "Monster Symphony",
    category: "Conciertos",
    city: "Quito",
    venue: "Coliseo Ruminahui",
    venueAddress: "Av. Ladron de Guevara y Toledo",
    date: "2026-05-16T20:00:00.000Z",
    time: "20:00",
    imageUrl: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=1400&q=80",
    galleryUrls: [
      "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=900&q=80",
      "https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=900&q=80"
    ],
    description: "Un espectaculo sinfonico-pop con escenografia inmersiva y visuales de gran formato.",
    synopsis: "Una produccion de alto impacto inspirada en las grandes giras de estadio, con secciones corales, cuerdas y una puesta en escena dramatica.",
    notes: "NOTA: Descuentos para personas con discapacidad aplican solo en localidad General con cupos limitados.",
    organizerName: "Nebula Live",
    featured: true,
    soldOut: false,
    presale: true,
    ticketTypes: [
      { id: "tt-1", name: "General", price: 45, description: "Acceso general" },
      { id: "tt-2", name: "VIP", price: 90, description: "Zona preferencial" },
      { id: "tt-3", name: "Monster Box", price: 160, description: "Experiencia premium" }
    ]
  },
  {
    id: "evt-2",
    slug: "hamlet-noir-guayaquil",
    name: "Hamlet Noir",
    category: "Teatro",
    city: "Guayaquil",
    venue: "Teatro Centro de Arte",
    venueAddress: "Km 4.5 Via a la Costa",
    date: "2026-04-11T19:30:00.000Z",
    time: "19:30",
    imageUrl: "https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=1400&q=80",
    galleryUrls: [
      "https://images.unsplash.com/photo-1518998053901-5348d3961a04?auto=format&fit=crop&w=900&q=80",
      "https://images.unsplash.com/photo-1504805572947-34fad45aed93?auto=format&fit=crop&w=900&q=80"
    ],
    description: "Una adaptacion teatral oscura y contemporanea de Shakespeare.",
    synopsis: "Entre luces de neon y musica original, Hamlet reimagina el clasico con una estetica noir y ritmo cinematografico.",
    notes: "NOTA: No se permite ingreso una vez iniciada la funcion.",
    organizerName: "Escena 593",
    featured: true,
    soldOut: false,
    presale: false,
    ticketTypes: [
      { id: "tt-4", name: "Platea", price: 32, description: "Asiento numerado" },
      { id: "tt-5", name: "Palco", price: 55, description: "Vista preferencial" }
    ]
  },
  {
    id: "evt-3",
    slug: "summit-ai-andes",
    name: "Summit AI Andes",
    category: "Seminarios",
    city: "Cuenca",
    venue: "Centro de Convenciones Mall del Rio",
    venueAddress: "Av. Felipe II",
    date: "2026-06-06T09:00:00.000Z",
    time: "09:00",
    imageUrl: "https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=1400&q=80",
    galleryUrls: [
      "https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=900&q=80",
      "https://images.unsplash.com/photo-1475721027785-f74eccf877e2?auto=format&fit=crop&w=900&q=80"
    ],
    description: "Tendencias reales de IA, producto y automatizacion para empresas en Ecuador.",
    synopsis: "Paneles, workshops y networking con speakers regionales sobre automatizacion, IA aplicada y adopcion empresarial.",
    notes: "NOTA: El pase workshop incluye coffee break y material digital.",
    organizerName: "Andes Tech Forum",
    featured: true,
    soldOut: false,
    presale: true,
    ticketTypes: [
      { id: "tt-6", name: "Acceso General", price: 65, description: "Conferencias y expo" },
      { id: "tt-7", name: "Workshop Pass", price: 120, description: "Incluye talleres" }
    ]
  },
  {
    id: "evt-4",
    slug: "futuro-creativo-fair",
    name: "Futuro Creativo Fair",
    category: "Otros",
    city: "Samborondon",
    venue: "Centro de Convenciones Plaza Lagos",
    venueAddress: "Plaza Lagos Town Center",
    date: "2026-03-28T10:00:00.000Z",
    time: "10:00",
    imageUrl: "https://images.unsplash.com/photo-1521334884684-d80222895322?auto=format&fit=crop&w=1400&q=80",
    galleryUrls: [
      "https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=900&q=80",
      "https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=900&q=80"
    ],
    description: "Feria creativa con marcas independientes, charlas y experiencias inmersivas.",
    synopsis: "Un encuentro vibrante de emprendimiento, diseno, gastronomia y cultura pop en formato marketplace premium.",
    notes: "NOTA: Ingreso gratuito para menores de 10 anos acompanados de un adulto.",
    organizerName: "Futuro Labs",
    featured: false,
    soldOut: false,
    presale: false,
    ticketTypes: [
      { id: "tt-8", name: "Day Pass", price: 18, description: "Ingreso por un dia" },
      { id: "tt-9", name: "Weekend Pass", price: 30, description: "Dos dias de acceso" }
    ]
  },
  {
    id: "evt-5",
    slug: "orquesta-del-sol",
    name: "Orquesta del Sol",
    category: "Conciertos",
    city: "Guayaquil",
    venue: "Arena Park Samborondon",
    venueAddress: "Km 7.5 Via Samborondon",
    date: "2026-07-19T21:00:00.000Z",
    time: "21:00",
    imageUrl: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1400&q=80",
    galleryUrls: [
      "https://images.unsplash.com/photo-1499364615650-ec38552f4f34?auto=format&fit=crop&w=900&q=80",
      "https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=900&q=80"
    ],
    description: "Una noche tropical con invitados especiales y produccion audiovisual de gran formato.",
    synopsis: "Show bailable con repertorio latino, visuales cinematicas y una puesta de luces inspirada en festivales internacionales.",
    notes: "NOTA: Evento para mayores de 16 anos.",
    organizerName: "Costa Beats",
    featured: false,
    soldOut: true,
    presale: false,
    ticketTypes: [
      { id: "tt-10", name: "General", price: 40, description: "Zona abierta" },
      { id: "tt-11", name: "VIP Deck", price: 110, description: "Vista elevada" }
    ]
  },
  {
    id: "evt-6",
    slug: "leadership-lab-ecuador",
    name: "Leadership Lab Ecuador",
    category: "Seminarios",
    city: "Quito",
    venue: "Swissotel Quito",
    venueAddress: "Av. 12 de Octubre y Luis Cordero",
    date: "2026-08-22T08:30:00.000Z",
    time: "08:30",
    imageUrl: "https://images.unsplash.com/photo-1515169067868-5387ec356754?auto=format&fit=crop&w=1400&q=80",
    galleryUrls: [
      "https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=900&q=80",
      "https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=900&q=80"
    ],
    description: "Jornada intensiva para lideres de equipos, founders y gerencias comerciales.",
    synopsis: "Un formato hands-on con metodologias de liderazgo, conversaciones dificiles y ejecucion de alto rendimiento.",
    notes: "NOTA: Cupos limitados por sala.",
    organizerName: "Scale People",
    featured: false,
    soldOut: false,
    presale: true,
    ticketTypes: [
      { id: "tt-12", name: "Standard", price: 79, description: "Conferencias" },
      { id: "tt-13", name: "Executive", price: 149, description: "Incluye mentoring" }
    ]
  }
];

export const mockOrders = [
  {
    id: "ord-1",
    orderNumber: "ORD-2026-00001",
    buyerEmail: "cliente@demo.com",
    eventSlug: "monster-symphony-quito",
    quantity: 2,
    total: 103.5,
    status: "PAID",
    paymentMethod: "CARD",
    createdAt: "2026-02-10T18:10:00.000Z"
  },
  {
    id: "ord-2",
    orderNumber: "ORD-2026-00013",
    buyerEmail: "cliente@demo.com",
    eventSlug: "summit-ai-andes",
    quantity: 1,
    total: 74.75,
    status: "AWAITING_TRANSFER",
    paymentMethod: "TRANSFER",
    createdAt: "2026-02-28T15:30:00.000Z"
  },
  {
    id: "ord-3",
    orderNumber: "ORD-2026-00020",
    buyerEmail: "admin@tudominio.com",
    eventSlug: "hamlet-noir-guayaquil",
    quantity: 3,
    total: 117,
    status: "PAID",
    paymentMethod: "CASH",
    createdAt: "2026-03-01T09:15:00.000Z"
  }
];

export const filterConfig = {
  categories: ["Conciertos", "Teatro", "Seminarios", "Otros"],
  cities: ["Quito", "Guayaquil", "Cuenca", "Samborondon"]
};

export function getFeaturedEvents() {
  return mockEvents.filter((event) => event.featured);
}

export function getUpcomingEvents() {
  return mockEvents;
}

export function getEventBySlug(slug) {
  return mockEvents.find((event) => event.slug === slug);
}

export function getMonthDateMap() {
  const pairs = new Map();

  mockEvents.forEach((event) => {
    const label = format(parseISO(event.date), "MMMM yyyy");
    if (!pairs.has(label)) pairs.set(label, event.date);
  });

  return [...pairs.entries()].map(([label, value]) => ({ label, value }));
}

export function filterEvents({ categorySlug, search, cityFilters = [], monthFilters = [] }) {
  return mockEvents.filter((event) => {
    const matchesCategory = !categorySlug || categorySlug === "todos"
      ? true
      : event.category.toLowerCase() === categorySlug.toLowerCase();
    const haystack = `${event.name} ${event.city} ${event.venue}`.toLowerCase();
    const matchesSearch = search ? haystack.includes(search.toLowerCase()) : true;
    const matchesCity = cityFilters.length ? cityFilters.includes(event.city) : true;
    const eventMonth = format(parseISO(event.date), "MMMM yyyy");
    const matchesMonth = monthFilters.length ? monthFilters.includes(eventMonth) : true;

    return matchesCategory && matchesSearch && matchesCity && matchesMonth;
  });
}
