import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Marquesina, MarquesinaVacia } from "@/components/inicio/Marquesina";
import { InicioSkeleton } from "@/components/PageSkeletons";
import { RecosRefresher } from "@/components/tonight/RecosWarming";
import { HoyActTwoServer } from "@/components/tonight/act-two/HoyActTwoServer";
import { deckRedirectTarget, marquesinaOf } from "@/lib/inicio/marquesina";
import { QUE_VER_PATH } from "@/lib/nav";
import { loadJuegosNovedad } from "@/lib/juegos/store";
import { requireUserId } from "@/lib/session";
import { formatUserPlatformsList } from "@/lib/streaming-platforms";
import { getTonightDecks } from "@/lib/tonight-store";

export const dynamic = "force-dynamic";

type InicioSearchParams = Record<string, string | string[] | undefined>;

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
  const target = deckRedirectTarget(params, QUE_VER_PATH);
  if (target) {
    redirect(target);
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
      {/* Top 10 en México and «Recién llegó» (FIL-I85-3): their own boundary, so the marquee never waits. */}
      <Suspense fallback={null}>
        <HoyActTwoServer userId={userId} userPlatforms={decks.userPlatforms} place="inicio" />
      </Suspense>
    </>
  );
};
