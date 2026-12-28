import { sql } from "drizzle-orm";
import { catalog, db } from "@/db";
import { loadAffinityLibrary } from "@/lib/affinity-store";
import { catalogIdFor } from "@/lib/catalog";
import { personasOf, vistasOf } from "@/lib/filas/cargar";
import { loadSets, loadTitulos } from "@/lib/filas/store";
import type { FilaTitulo } from "@/lib/filas/types";
import { titleKeyOf } from "@/lib/pide/engine";
import { getTmdbPersonFilmography, isTmdbConfigured } from "@/lib/tmdb";
import { withTimeout } from "@/lib/with-timeout";

/** One of «Tu gente»: what the person has seen of them, with their own stars, and what is missing. */

const ESPERA_MS = 4000;
const FALTAN_MAX = 40;

export type PersonaVista = {
  id: number;
  name: string;
  profilePath: string | null;
  role: "director" | "cast";
  /** Average of the person's own stars, 1–10; null without any. */
  stars: number | null;
  faltan: FilaTitulo[];
  vistas: FilaTitulo[];
  /** Everything counted in the ring: what was seen and what is missing, known or not. */
  total: number;
};

export const cargarPersona = async (userId: string, id: number, role: "director" | "cast", now = new Date()): Promise<PersonaVista | null> => {
  const [library, sets, work, rows] = await Promise.all([
    loadAffinityLibrary(userId, now),
    loadSets(userId),
    isTmdbConfigured() ? withTimeout(getTmdbPersonFilmography(id, role === "director" ? "director" : "reparto").catch(() => null), ESPERA_MS, null) : null,
    db
      .select({ id: catalog.id, people: catalog.tmdbPeople })
      .from(catalog)
      .where(sql`jsonb_typeof(${catalog.tmdbPeople}) = 'array' and ${catalog.tmdbPeople} @> ${JSON.stringify([{ id }])}::jsonb`)
      .orderBy(sql`${catalog.imdbVotes} desc nulls last`)
      .limit(120),
  ]);
  const inRole = (people: ReturnType<typeof personasOf>) => people.find((one) => one.id === id && one.role === role);
  const vistas = vistasOf(library).filter((vista) => inRole(vista.people));
  const known = rows.flatMap((row) => {
    const person = inRole(personasOf(row.people));
    return person ? [{ id: row.id, person }] : [];
  });
  const person = work?.person ?? known[0]?.person ?? (vistas[0] ? inRole(vistas[0].people) : null);
  if (!person?.name) return null;

  const seen = new Set(vistas.map((vista) => vista.id));
  // A fallback role would be another person's work: only the role that was asked for counts.
  const asked = work && work.role === (role === "director" ? "director" : "reparto") ? work.entries.filter((entry) => !entry.aside && entry.posterPath) : [];
  const entries = [...asked].sort((a, b) => b.votes - a.votes);
  const byId = new Map(entries.map((entry) => [catalogIdFor(entry.kind, entry.tmdbId), entry]));
  const missing = [...new Set([...byId.keys(), ...known.map((row) => row.id)])].filter((one) => !seen.has(one));
  const titulos = await loadTitulos(userId, [...seen, ...missing.slice(0, FALTAN_MAX * 2)], sets);
  const faltan = missing.flatMap((one): FilaTitulo[] => {
    const title = titulos.get(one);
    if (title) return title.posterPath && !title.seen && !sets.excluded.has(title.key) ? [title] : [];
    const entry = byId.get(one);
    if (!entry) return [];
    const key = titleKeyOf(entry.kind, entry.tmdbId);
    if (sets.excluded.has(key)) return [];
    return [{ id: one, key, tmdbId: entry.tmdbId, kind: entry.kind, name: entry.name, year: entry.year, posterPath: entry.posterPath, ambient: null, platform: null, runtimeMinutes: null, seen: false, saved: sets.saved.has(key), rating: null }];
  });
  // What they can watch now goes first; inside each half, the best known.
  const ordered = [...faltan.filter((title) => title.platform), ...faltan.filter((title) => !title.platform)].slice(0, FALTAN_MAX);
  const stars = vistas.flatMap((vista) => vista.stars ?? []);
  return {
    id,
    name: person.name,
    profilePath: person.profilePath ?? null,
    role,
    stars: stars.length > 0 ? stars.reduce((sum, one) => sum + one, 0) / stars.length : null,
    faltan: ordered,
    vistas: vistas
      .sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0) || b.at.getTime() - a.at.getTime())
      .flatMap((vista) => titulos.get(vista.id) ?? [])
      .filter((title) => title.posterPath),
    total: seen.size + missing.length,
  };
};
