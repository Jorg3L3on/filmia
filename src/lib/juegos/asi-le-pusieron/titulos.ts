/**
 * «Así le pusieron» (FIL-107): comparing titles. Pure.
 *
 * Two titles are «the same» when only accents, capitals, punctuation or spaces tell them apart:
 * «¡Olvídate de mí!» is «olvidate de mi». The pool keeps a film only when its title in Spain is
 * not the same as the Mexican one, and a person who types the real title is asked for another.
 */

export const normalizaTitulo = (titulo: string) =>
  titulo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " y ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export const mismoTitulo = (a: string, b: string) => normalizaTitulo(a) === normalizaTitulo(b);

const VACIAS = new Set(["el", "la", "los", "las", "un", "una", "unos", "unas", "de", "del", "y", "a", "en", "the", "of", "and"]);

const palabras = (titulo: string) => normalizaTitulo(titulo).split(" ").filter((palabra) => palabra.length > 0 && !VACIAS.has(palabra));

/**
 * How much two titles share, from 0 (no word in common) to 1 (the same words): the words of the
 * shorter one found in the longer one, articles and «de» aside.
 */
export const parecido = (a: string, b: string) => {
  const [corta, larga] = [palabras(a), palabras(b)].sort((x, y) => x.length - y.length) as [string[], string[]];
  if (corta.length === 0) return larga.length === 0 ? 1 : 0;
  const otras = new Set(larga);
  return corta.filter((palabra) => otras.has(palabra)).length / corta.length;
};

/**
 * Whether the title in Spain really differs from the Mexican one: not the same title, and not the
 * same title with a number or a subtitle glued on («Toy Story» / «Toy Story (Juguetes)»), where
 * every word of one is in the other.
 */
export const distintoDeVerdad = (mx: string, es: string) => !mismoTitulo(mx, es) && parecido(mx, es) < 1;

/** What a person typed as their invention: one line, no stray spaces, at most `max` characters. */
export const limpiaInvento = (input: unknown, max: number) => {
  if (typeof input !== "string") return null;
  const texto = [...input.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim()].slice(0, max).join("").trim();
  return normalizaTitulo(texto).length > 0 ? texto : null;
};
