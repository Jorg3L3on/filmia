import type { Platform } from "@/db/enums";
import type { PideTitle } from "@/lib/pide/engine";
import type { PedidoSummary } from "@/lib/pide/pedidos";

/** «Tus pedidos» with their covers, as «Se me antoja» draws them. Pure: the server and the page share it. */

export type Cubierta = { key: string; name: string; posterPath: string | null; platform: Platform | null };
export type Antojo = PedidoSummary & { covers: Cubierta[] };

const CUBIERTAS_MAX = 14;

export const cubiertasDe = (titles: readonly PideTitle[]): Cubierta[] =>
  titles
    .filter((title) => title.posterPath)
    .slice(0, CUBIERTAS_MAX)
    .map((title) => ({ key: title.key, name: title.name, posterPath: title.posterPath, platform: title.where.tier === "mine" || title.where.tier === "stream" ? title.where.platform : null }));

const DIA = 24 * 60 * 60 * 1000;
const noon = (day: string) => new Date(`${day}T12:00:00Z`);
const format = (date: Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-MX", { ...options, timeZone: "UTC" }).format(date).replace(".", "");

/** «Hoy», «Ayer», «Jueves», «12 dic»; both are Mexico City days. */
export const cuando = (day: string, today: string): string => {
  const days = Math.round((noon(today).getTime() - noon(day).getTime()) / DIA);
  if (days <= 0) return "Hoy";
  if (days === 1) return "Ayer";
  if (days < 7) {
    const name = format(noon(day), { weekday: "long" });
    return name.charAt(0).toUpperCase() + name.slice(1);
  }
  const date = noon(day);
  return `${date.getUTCDate()} ${format(date, { month: "short" })}${day.slice(0, 4) === today.slice(0, 4) ? "" : ` ${day.slice(0, 4)}`}`;
};
