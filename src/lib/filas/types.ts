import type { Platform, TitleKind } from "@/db/enums";

/**
 * Para ti's rows, the shared shapes. A `Fila` is what is stored per person: a theme and the titles
 * that go in it, by catalog id. A `FilaVista` is the same row as the page draws it, with its covers.
 */

export type Familia =
  | "ano"
  | "ruta"
  | "porque"
  | "gente"
  | "director"
  | "actor"
  | "genero"
  | "grandes"
  | "series"
  | "veta"
  | "antojo"
  | "momento"
  | "nuevas"
  | "lista"
  | "sorpresa"
  | "mezcla"
  | "pregunta";

/** How close to the person's own taste a row is: of every ten, about seven, two and one. */
export type Cercania = "mia" | "cerca" | "sorpresa";

export type Cara = { id: number; name: string; short: string; profilePath: string | null; role: "director" | "cast" };

export type Fila = {
  /** Stable: the same theme keeps its key from one day to the next. */
  key: string;
  familia: Familia;
  title: string;
  /** The small line over the title. */
  why: string | null;
  /** What «Más de esto» and «Menos de esto» act on: `g:27`, `p:525`, `familia:nuevas`. */
  temas: string[];
  cercania: Cercania;
  ids: string[];
  /** More of the same, for the opened row. */
  mas?: string[];
  /** The person the row is about. */
  cara?: Cara;
  /** The title that led here: its small cover goes next to the row's name. */
  semilla?: { key: string; name: string; posterPath: string | null };
  /** «Tu gente». */
  gente?: Cara[];
  /** The conversation of «Se me antoja» it came from. */
  pedido?: string;
  /** A Filmia list's address. */
  lista?: string;
  /** «Antes de…»: the premiere it leads to. */
  estreno?: { tmdbId: number; name: string; posterPath: string | null; backdropPath: string | null; date: string };
};

export type FilaTitulo = {
  id: string;
  /** `M603` / `S1396`. */
  key: string;
  tmdbId: number;
  kind: TitleKind;
  name: string;
  year: number | null;
  posterPath: string | null;
  /** The poster's colour, «r g b». */
  ambient: string | null;
  /** Where it streams, the person's own service first. */
  platform: Platform | null;
  runtimeMinutes: number | null;
  seen: boolean;
  saved: boolean;
  /** The person's own stars, 1–10. */
  rating: number | null;
};

/** Which rows: the person's platforms or everything, and which kind. */
export type Filtro = `${"mine" | "all"}:${"all" | TitleKind}`;

export type FilaVista = Omit<Fila, "ids" | "mas" | "temas" | "cercania"> & { titles: FilaTitulo[]; total: number };

/** What the person told us about a theme, or showed by passing it by. */
export type Senal = { key: string; gusto: -1 | 0 | 1; restUntil: Date | null };

/** Films a new person picks before their rows are made. */
export const EMPEZAR_MIN = 3;
