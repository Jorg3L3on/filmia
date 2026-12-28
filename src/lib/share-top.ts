import { excerpt } from "@/lib/share-card";

/** «Compartir tu top» (FIL-154), the pure half: what the image and the public page say and how the posters fall. */

/** The image is a top ten, however long the person's list is. */
export const TOP_COMPARTIDO = 10;

const NAME_MAX = 18;

/** The owner's first name as the image shows it; null without one, or when what is stored is an email. */
export const topOwnerName = (name: string | null | undefined): string | null => {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  return first && !first.includes("@") ? excerpt(first, NAME_MAX) : null;
};

/** «El top 10 de Mariana»; without a name, «Mi top 10»; a single film is «El número 1 de…». */
export const topRotulo = (owner: string | null, count: number) => {
  const what = count === 1 ? "número 1" : `top ${count}`;
  return owner ? `El ${what} de ${owner}` : `Mi ${what}`;
};

export const topTitulo = (year: number) => `Lo mejor de ${year}`;

/**
 * Posters after the first, by row: one row up to five, then two with the wider posters (the better
 * places) on top.
 */
export const filasDelTop = (count: number): number[] => {
  const rest = Math.min(Math.max(count, 1), TOP_COMPARTIDO) - 1;
  if (rest === 0) return [];
  if (rest <= 5) return [rest];
  const top = Math.floor(rest / 2);
  return rest === 6 ? [2, 4] : [top, rest - top];
};

/** What a screen reader hears for the image. */
export const topAlt = (year: number, names: readonly string[]) =>
  `${topTitulo(year)}: ${names.map((name, index) => `${index + 1}, ${name}`).join("; ")}.`;

/** The file the phone saves or sends. */
export const topFileName = (year: number) => `filmia-top-${year}.jpg`;

/** Header of an image with a poster missing that should be there: the sheet offers to try again. */
export const TOP_IMAGE_INCOMPLETE = "x-filmia-incompleta";
