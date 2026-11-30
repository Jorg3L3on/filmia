/**
 * FIL-I65-2 · ADN trait schema v1: what Claude reads for every catalog title. Each trait is a
 * 0–100 score of how strongly the title HAS it, defined in one line with two anchor films so
 * readings stay comparable across titles and models. Plus the youngest age the title suits and
 * how well the model knows it.
 *
 * The first fifteen are the comedy-relevant traits of the 2026-11-29 trial (doc «Trial method»);
 * the last five cover what other genres need: fear, spectacle, thought, pace and violence. The
 * order is the storage order of `CatalogDna.traits`: never reorder; add at the end and bump
 * `DNA_SCHEMA_VERSION` (every title is then read again).
 *
 * Shared by server and browser (the session engine of phase 4 reads it): no imports.
 */

export const DNA_SCHEMA_VERSION = 1;

export type TraitDef = {
  key: string;
  /** Spanish label for screens and dials. */
  label: string;
  /** Plain labels for the two sides of a dial (low, high). */
  sides: readonly [string, string];
  /** What 100 means, for the model. */
  definition: string;
  /** Two anchors: a film near the top and one near the bottom, with their scores. */
  anchors: readonly [string, number][];
};

export const TRAITS = [
  { key: "risa", label: "Risa", sides: ["Seria", "Para reír"], definition: "how much it makes people laugh out loud", anchors: [["Airplane!", 98], ["The Godfather", 3]] },
  { key: "absurdo", label: "Absurdo", sides: ["Con los pies en la tierra", "Absurda"], definition: "absurd, surreal, nonsense humour", anchors: [["Monty Python and the Holy Grail", 97], ["Lady Bird", 5]] },
  { key: "grueso", label: "Humor grueso", sides: ["Fina", "Grosera"], definition: "crude, raunchy, gross-out humour", anchors: [["Superbad", 88], ["Paddington 2", 2]] },
  { key: "filo", label: "Sátira", sides: ["Sin filo", "Con filo"], definition: "biting satire that mocks power, institutions or society", anchors: [["Dr. Strangelove", 98], ["Toy Story", 5]] },
  { key: "negro", label: "Humor negro", sides: ["Luminosa", "Humor negro"], definition: "laughs at death, misery or cruelty", anchors: [["In Bruges", 90], ["Mamma Mia!", 2]] },
  { key: "ingenio", label: "Ingenio", sides: ["Directa", "Ingeniosa"], definition: "wit: clever dialogue, wordplay, sharp writing", anchors: [["His Girl Friday", 95], ["Dumb and Dumber", 15]] },
  { key: "incomodo", label: "Incomodidad", sides: ["Cómoda", "Incómoda"], definition: "cringe and awkward situations played for discomfort", anchors: [["Borat", 90], ["Finding Nemo", 3]] },
  { key: "tierno", label: "Ternura", sides: ["Fría", "Tierna"], definition: "warmth and tenderness", anchors: [["Paddington 2", 96], ["Uncut Gems", 4]] },
  { key: "romance", label: "Romance", sides: ["Sin romance", "Romántica"], definition: "weight of the love story", anchors: [["Before Sunrise", 96], ["Mad Max: Fury Road", 5]] },
  { key: "drama", label: "Drama", sides: ["Ligera", "Dramática"], definition: "weight of emotional drama", anchors: [["Manchester by the Sea", 96], ["Airplane!", 4]] },
  { key: "tension", label: "Tensión", sides: ["Relajada", "Tensa"], definition: "suspense and tension", anchors: [["Uncut Gems", 95], ["Paddington 2", 10]] },
  { key: "oscuro", label: "Oscuridad", sides: ["Luminosa", "Oscura"], definition: "dark, bleak tone", anchors: [["Se7en", 95], ["Mamma Mia!", 3]] },
  { key: "raro", label: "Rareza", sides: ["Convencional", "Rara"], definition: "strange, unconventional, weird", anchors: [["Eraserhead", 98], ["Toy Story", 10]] },
  { key: "ninos", label: "Para niños", sides: ["Para adultos", "Para niños"], definition: "made for children to watch", anchors: [["Toy Story", 95], ["Pulp Fiction", 0]] },
  { key: "autor", label: "De autor", sides: ["Palomera", "De autor"], definition: "auteur, art-house, director-driven (0 = mainstream crowd-pleaser)", anchors: [["Persona", 98], ["Furious 7", 4]] },
  { key: "miedo", label: "Miedo", sides: ["Sin sustos", "Da miedo"], definition: "how scary it is", anchors: [["Hereditary", 95], ["Shaun of the Dead", 30]] },
  { key: "espectaculo", label: "Espectáculo", sides: ["Íntima", "Espectáculo"], definition: "spectacle: big-screen scale, action set pieces, effects", anchors: [["Dune: Part Two", 96], ["12 Angry Men", 3]] },
  { key: "pensar", label: "Deja pensando", sides: ["Para desconectar", "Deja pensando"], definition: "how much it leaves people thinking afterwards", anchors: [["Arrival", 92], ["Dumb and Dumber", 4]] },
  { key: "ritmo", label: "Ritmo", sides: ["Pausada", "Trepidante"], definition: "pace: 100 relentless, 0 slow and contemplative", anchors: [["Mad Max: Fury Road", 98], ["Jeanne Dielman", 3]] },
  { key: "violencia", label: "Violencia", sides: ["Sin violencia", "Violenta"], definition: "on-screen violence", anchors: [["John Wick", 92], ["Amélie", 2]] },
] as const satisfies readonly TraitDef[];

export type TraitKey = (typeof TRAITS)[number]["key"];
export const TRAIT_KEYS: readonly TraitKey[] = TRAITS.map((trait) => trait.key);
export const TRAIT_COUNT = TRAITS.length;

/** Index of a trait in `CatalogDna.traits`. */
export const traitIndex = (key: TraitKey) => TRAIT_KEYS.indexOf(key);

/** The youngest age a title suits, in years. */
export const AGE_MAX = 18;

/** One title's reading. */
export type DnaReading = {
  traits: number[];
  age: number;
  confidence: number;
};
