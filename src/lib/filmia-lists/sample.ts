import type { FilmiaListMeta } from "@/lib/filmia-lists/core";

/**
 * FIL-IDEA45 · the two example lists the local demo database carries (`npm run db:seed:audit`).
 * Fake people and example.com sources only: nothing here is attributed to a real person.
 * Ids and slugs carry the ticket key so they never collide with another step's sample rows.
 */
export type FilmiaSampleList = FilmiaListMeta & {
  id: string;
  slug: string;
  description: string;
  year: number | null;
};

export const FILMIA_SAMPLE_LISTS = [
  {
    id: "fil-idea45-dijo",
    slug: "fil-idea45-favoritas-2025",
    name: "Las favoritas de 2025 de una directora",
    description: "Ejemplo de una lista «lo dijo»: una persona, su fuente y el enlace.",
    source: "DIJO",
    saidBy: "Directora de Ejemplo",
    sourceName: "Entrevista de ejemplo",
    sourceUrl: "https://example.com/fil-idea45/entrevista",
    year: 2025,
  },
  {
    id: "fil-idea45-seleccion",
    slug: "fil-idea45-thrillers",
    name: "Thrillers que no te sueltan",
    description: "Ejemplo de una selección de Filmia.",
    source: "SELECCION",
    saidBy: null,
    sourceName: null,
    sourceUrl: null,
    year: null,
  },
] as const satisfies readonly FilmiaSampleList[];
