import { MAYOR_LENSES, type MayorLensId } from "@/lib/juegos/mayor/core";

/** Mayor o menor's words and its numbers as text, shared by the game and the portada of Extras (FIL-104). Pure. */

/** «2 h 10 min» → 130. */
const parseRuntime = (text: string) => {
  const hours = /(\d+)\s*h/.exec(text)?.[1];
  const minutes = /(\d+)\s*min/.exec(text)?.[1];
  return (hours ? Number(hours) * 60 : 0) + (minutes ? Number(minutes) : 0);
};

/** The value as a count: tenths for IMDb, units otherwise. */
export const unitsOf = (lens: MayorLensId, text: string): number | null => {
  const value = lens === "runtime" ? parseRuntime(text) : Number.parseFloat(text);
  if (!Number.isFinite(value)) return null;
  return lens === "imdb" ? Math.round(value * 10) : Math.round(value);
};

export const formatUnits = (lens: MayorLensId, units: number) => {
  const whole = Math.max(0, Math.round(units));
  if (lens === "imdb") return (whole / 10).toFixed(1);
  return lens === "runtime" ? MAYOR_LENSES.runtime.format(whole) : String(whole);
};

/** «0.2 más», «3 años antes», «12 min más». */
export const diferencia = (lens: MayorLensId, from: number, to: number) => {
  const size = Math.abs(to - from);
  if (size === 0) return "Iguales";
  if (lens === "year") return `${size} ${size === 1 ? "año" : "años"} ${to > from ? "después" : "antes"}`;
  return `${lens === "imdb" ? (size / 10).toFixed(1) : lens === "runtime" ? `${size} min` : size} ${to > from ? "más" : "menos"}`;
};

/** What each lens asks. «Más» is always over the line and «Menos» under it. */
export const PREGUNTA: Record<MayorLensId, { dato: string; mas: string; menos: string; pregunta: (name: string) => string }> = {
  imdb: { dato: "Nota de IMDb", mas: "Más", menos: "Menos", pregunta: (name) => `¿Tiene más o menos nota que ${name}?` },
  year: { dato: "Año de estreno", mas: "Después", menos: "Antes", pregunta: (name) => `¿Se estrenó antes o después que ${name}?` },
  runtime: { dato: "Duración", mas: "Más", menos: "Menos", pregunta: (name) => `¿Dura más o menos que ${name}?` },
  critica: { dato: "Público en IMDb", mas: "Más", menos: "Menos", pregunta: () => "¿La crítica le puso más o menos que el público?" },
};
