/** The words of Para ti's rows, pure. Short on purpose: the covers do the talking. */

type Genero = { mejores: string; nombre: string };

/** TMDB genre ids, movies and series, as a row says them. */
export const GENEROS: Record<number, Genero> = {
  28: { mejores: "Las mejores de acción", nombre: "Acción" },
  12: { mejores: "Las mejores de aventura", nombre: "Aventura" },
  16: { mejores: "Las mejores animadas", nombre: "Animación" },
  35: { mejores: "Las mejores comedias", nombre: "Comedia" },
  80: { mejores: "Las mejores de crimen", nombre: "Crimen" },
  99: { mejores: "Los mejores documentales", nombre: "Documental" },
  18: { mejores: "Los mejores dramas", nombre: "Drama" },
  10751: { mejores: "Las mejores para la familia", nombre: "Familia" },
  14: { mejores: "Las mejores de fantasía", nombre: "Fantasía" },
  36: { mejores: "Las mejores de historia", nombre: "Historia" },
  27: { mejores: "Las mejores de terror", nombre: "Terror" },
  10402: { mejores: "Las mejores de música", nombre: "Música" },
  9648: { mejores: "Las mejores de misterio", nombre: "Misterio" },
  10749: { mejores: "Las mejores de romance", nombre: "Romance" },
  878: { mejores: "Las mejores de ciencia ficción", nombre: "Ciencia ficción" },
  53: { mejores: "Las mejores de suspenso", nombre: "Suspenso" },
  10752: { mejores: "Las mejores de guerra", nombre: "Guerra" },
  37: { mejores: "Los mejores westerns", nombre: "Western" },
  10759: { mejores: "Series de acción", nombre: "Acción" },
  10765: { mejores: "Series de otros mundos", nombre: "Otros mundos" },
  10768: { mejores: "Series de guerra y política", nombre: "Guerra y política" },
};

export const mejoresDe = (genre: number, serie: boolean) => {
  const known = GENEROS[genre];
  if (!known) return null;
  if (!serie || known.mejores.startsWith("Series")) return known.mejores;
  return genre === 99 ? "Series documentales" : genre === 16 ? "Series animadas" : `Series de ${known.nombre.toLowerCase()}`;
};

/** 1990 → «los 90»; 2010 → «los 2010». */
export const decadaLabel = (decade: number) => `los ${decade < 2000 ? decade % 100 : decade}`;

const PARTICULAS = new Set(["de", "del", "la", "las", "los", "van", "von", "der", "den", "di", "da", "dos", "du", "le", "el", "st.", "mac", "ben"]);

/**
 * How a row names a person: «Nolan», «De Niro», «del Toro». Only a plain two-word name is cut; with
 * more words, or a hyphen («Bong Joon-ho»), the last one may not be the family name: it goes whole.
 */
export const nombreCorto = (name: string) => {
  const words = name.trim().split(/\s+/);
  if (words.length < 2 || words.some((word) => word.includes("-"))) return name.trim();
  const at = words.findIndex((word, index) => index > 0 && PARTICULAS.has(word.toLowerCase()));
  if (at > 0) return words.slice(at).join(" ");
  return words.length === 2 ? words[1]! : name.trim();
};
