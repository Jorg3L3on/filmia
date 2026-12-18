import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

type InicioSearchParams = Record<string, string | string[] | undefined>;

/** Params that used to open the deck at «/»: those links now land in Qué ver unchanged. */
const DECK_PARAMS = ["lente", "categoria", "carta", "mode", "view", "month", "day", "kind", "platform", "sort", "minePlatforms", "seriesStatus"] as const;

const DOORS = [
  { href: "/que-ver", label: "Qué ver", hint: "El mazo de hoy" },
  { href: "/extras", label: "Retos", hint: "Lo que te espera" },
  { href: "/ver-juntos", label: "Ver juntos", hint: "Una sala con alguien" },
  { href: "/para-ti", label: "Para ti", hint: "Descubre algo nuevo" },
] as const;

const SLOTS = [
  { id: "tarjeta", label: "Lo que te toca hoy" },
  { id: "tus-listas", label: "Tus listas" },
  { id: "listas-filmia", label: "Listas de Filmia" },
  { id: "cines", label: "Estrenos en cines" },
] as const;

/** Inicio (FIL-IDEA47-1): greeting, the four doors and empty slots the next steps fill. */
export default async function InicioPage({ searchParams }: { searchParams: Promise<InicioSearchParams> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of DECK_PARAMS) {
    const value = params[key];
    for (const item of Array.isArray(value) ? value : value ? [value] : []) {
      query.append(key, item);
    }
  }
  if (query.size > 0) {
    redirect(`/que-ver?${query.toString()}`);
  }

  const user = await requireUser();
  const name = (user as { name?: string | null }).name?.split(" ")[0];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-28 pt-6 lg:grid lg:grid-cols-2 lg:gap-8">
      <section className="lg:col-span-2">
        <h1 className="text-2xl font-semibold">{name ? `Hola, ${name}` : "Hola"}</h1>
      </section>
      <div className="mt-4 space-y-4">
        <section data-slot={SLOTS[0].id} aria-label={SLOTS[0].label} className="min-h-40 rounded-2xl border border-white/10" />
        <nav aria-label="Puertas" className="grid grid-cols-2 gap-3">
          {DOORS.map((door) => (
            <Link key={door.href} href={door.href} className="rounded-2xl border border-white/10 p-4">
              <span className="block font-medium">{door.label}</span>
              <span className="block text-sm opacity-70">{door.hint}</span>
            </Link>
          ))}
        </nav>
      </div>
      <div className="mt-4 space-y-4">
        {SLOTS.slice(1).map((slot) => (
          <section key={slot.id} data-slot={slot.id} aria-label={slot.label} className="min-h-24 rounded-2xl border border-white/10" />
        ))}
      </div>
    </div>
  );
}
