import { EstrenosGame } from "@/components/juegos/EstrenosGame";
import { PaginaExtras } from "@/components/juegos/portada/PaginaExtras";
import { mxToday } from "@/lib/cine-core";
import { monthName, monthOf } from "@/lib/juegos/estrenos/core";
import { ensureEstrenos, loadEstrenos } from "@/lib/juegos/estrenos/store";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Quiniela de estrenos" } as const;

/**
 * Quiniela de estrenos (FIL-I55-1, board G-2-estrenos): the month's most awaited releases from
 * Cine. Everyone competes in one pool; others' forecasts show on the release day.
 */
export default async function EstrenosPage() {
  const userId = await requireUserId();
  const now = new Date();
  await ensureEstrenos(now).catch((error) => console.error("[estrenos] ensure failed", error));
  const cards = await loadEstrenos(userId, now);

  return (
    <PaginaExtras tinte="estrenos" titulo="Quiniela de estrenos" rotulo={`Entre todos · ${monthName(monthOf(mxToday(now)))}`}>
      <p className="ex-lema">¿Qué nota de IMDb va a tener dos semanas después de estrenarse? Se cierra el día del estreno y gana quien quede más cerca.</p>
      {cards.length > 0 ? (
        <EstrenosGame cards={cards} />
      ) : (
        <p className="ex-panel is-texto">Todavía no hay estrenos grandes en cartelera para este mes ni el que sigue. Vuelve en unos días.</p>
      )}
      <p className="ex-nota">Los pronósticos de los demás se ven el día del estreno, cuando ya nadie puede cambiar el suyo. Nada de esto entra a tu filmoteca.</p>
    </PaginaExtras>
  );
}
