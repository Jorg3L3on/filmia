import type { SenalGuardada } from "@/lib/filas/senales";

const fecha = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", timeZone: "America/Mexico_City" });

/** What the person told Para ti, in words, for «Tu gusto». Rows only passed by say nothing. */
export const dichoDeSenales = (senales: readonly SenalGuardada[], now: Date): Array<{ key: string; name: string; said: string }> =>
  senales.flatMap((senal) => {
    const parts = [
      senal.gusto === 1 ? "Más de esto." : senal.gusto === -1 ? "Menos de esto." : null,
      senal.restUntil && senal.restUntil > now ? `Descansa hasta el ${fecha.format(senal.restUntil)}.` : null,
    ].filter(Boolean);
    return parts.length > 0 ? [{ key: senal.key, name: senal.label, said: parts.join(" ") }] : [];
  });
