import type { TeTocaItem } from "@/lib/juegos/retos/store";

/**
 * What the big «Juega ahora» card on top of Extras offers (FIL-I76). Step 1 holds the name, the
 * types and a simple pick; step 2 completes it (the half-played daily first, posters, the button).
 */

/** A daily as the card sees it: where it opens and whether the person played it today. */
export type AhoraDiaria = {
  id: string;
  name: string;
  href: string;
  state: "new" | "half" | "played";
  /** Real posters of today's round, when the game has a film behind it. */
  posters?: string[];
};

export type AhoraInput = {
  /** Retos waiting for the person, newest first. */
  teToca: TeTocaItem[];
  /** Today's dailies, in cartel order. */
  diarias: AhoraDiaria[];
  /** Whether the person ever finished a game in Extras. */
  everPlayed: boolean;
};

export type Ahora =
  | { kind: "reto"; retos: TeTocaItem[] }
  | { kind: "diaria"; diaria: AhoraDiaria }
  | { kind: "cerrado" }
  | { kind: "primera"; diaria: AhoraDiaria | null };

/** The id of the game the card offers, so the lists below can leave it out. */
export const ahoraJuegoId = (ahora: Ahora): string | null =>
  ahora.kind === "diaria" || ahora.kind === "primera" ? (ahora.diaria?.id ?? null) : null;

export const juegaAhora = ({ teToca, diarias, everPlayed }: AhoraInput): Ahora => {
  if (teToca.length > 0) return { kind: "reto", retos: teToca };
  const pending = diarias.find((diaria) => diaria.state !== "played");
  if (!everPlayed) return { kind: "primera", diaria: pending ?? null };
  return pending ? { kind: "diaria", diaria: pending } : { kind: "cerrado" };
};
