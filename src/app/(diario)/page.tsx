import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Marquesina, MarquesinaVacia } from "@/components/inicio/Marquesina";
import { InicioSkeleton } from "@/components/PageSkeletons";
import { RecosRefresher } from "@/components/tonight/RecosWarming";
import { marquesinaOf } from "@/lib/inicio/marquesina";
import { loadJuegosNovedad } from "@/lib/juegos/store";
import { requireUserId } from "@/lib/session";
import { formatUserPlatformsList } from "@/lib/streaming-platforms";
import { getTonightDecks } from "@/lib/tonight-store";

export const dynamic = "force-dynamic";

type InicioSearchParams = Record<string, string | string[] | undefined>;

/** Params that used to open the deck at «/»: those links now land in Qué ver unchanged. */
const DECK_PARAMS = ["lente", "categoria", "carta", "animo", "tengo", "mode", "view", "month", "day", "kind", "platform", "sort", "minePlatforms", "seriesStatus"] as const;

/**
 * Inicio (FIL-I85-1): where the phone starts. On top, Extras and «Qué ver» with tonight's deck in
 * small; the deck itself lives in /que-ver. The blocks under it arrive with the next steps.
 */
export default function InicioPage({ searchParams }: { searchParams: Promise<InicioSearchParams> }) {
  return (
    <Suspense fallback={<InicioSkeleton />}>
      <InicioShell searchParams={searchParams} />
    </Suspense>
  );
}

const InicioShell = async ({ searchParams }: { searchParams: Promise<InicioSearchParams> }) => {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of DECK_PARAMS) {
    const value = params[key];
    for (const item of Array.isArray(value) ? value : value ? [value] : []) {
      query.append(key, item);
    }
  }
  if (query.size > 0) {
    redirect(`/que-ver?${query.toString()}`);
  }

  const userId = await requireUserId();
  const [decks, juegosFresh] = await Promise.all([
    getTonightDecks(userId),
    // Extras' door must never take Inicio down (FIL-I50-2): no dot is the fallback.
    loadJuegosNovedad(userId).catch(() => false),
  ]);

  if (decks.userPlatforms.length === 0) {
    return (
      <MarquesinaVacia
        juegosFresh={juegosFresh}
        eyebrow="Falta un paso"
        line="Qué ver solo muestra lo incluido en tus suscripciones de México. Elígelas en Perfil."
        actionHref="/perfil#plataformas"
        actionLabel="Elegir plataformas"
      />
    );
  }

  const data = marquesinaOf(decks.lenses);
  if (!data) {
    // FIL-26: while the pool is being built the deck has nothing yet; say so and look again.
    if (decks.recosWarming) {
      return (
        <>
          <MarquesinaVacia
            juegosFresh={juegosFresh}
            eyebrow="Armando tu mazo"
            line="Estamos buscando qué recomendarte. En un momento aparece aquí."
            actionHref="/buscar"
            actionLabel="Buscar un título"
          />
          <RecosRefresher />
        </>
      );
    }
    return (
      <MarquesinaVacia
        juegosFresh={juegosFresh}
        eyebrow="Tu mazo está vacío"
        line={
          decks.queueSize === 0
            ? "Guarda tres títulos y Filmia elige por ti cada noche."
            : `Hoy solo cuenta lo incluido en ${formatUserPlatformsList(decks.userPlatforms)}. Renta y compra no cuentan.`
        }
        actionHref="/buscar"
        actionLabel="Buscar un título"
      />
    );
  }

  return (
    <>
      <Marquesina data={data} nightEnds={decks.nightEnds} juegosFresh={juegosFresh} />
      {decks.recosWarming ? <RecosRefresher /> : null}
    </>
  );
};
