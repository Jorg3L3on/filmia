import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { AvisoTuTurno } from "@/components/inicio/AvisoTuTurno";
import { DiariasHoy, FinDeInicio } from "@/components/inicio/Diarias";
import { ParaEmpezar } from "@/components/inicio/Empezar";
import { HoyBoletos } from "@/components/inicio/HoyBoletos";
import { Marquesina, MarquesinaVacia } from "@/components/inicio/Marquesina";
import { MejorDelAno } from "@/components/inicio/MejorDelAno";
import { ListasPublicas } from "@/components/inicio/Publicas";
import { InicioSkeleton } from "@/components/PageSkeletons";
import { RecosRefresher } from "@/components/tonight/RecosWarming";
import { HoyActTwoServer } from "@/components/tonight/act-two/HoyActTwoServer";
import { mxToday } from "@/lib/cine-core";
import { defaultTopYear } from "@/lib/cine-top";
import { getUserYearTop, getWatchedMoviesOfYear } from "@/lib/cine-top-store";
import { deckRedirectTarget, marquesinaOf, sinPlataformasLine } from "@/lib/inicio/marquesina";
import { mejorEditHref, mejorOf } from "@/lib/inicio/mejor";
import { loadPublicas } from "@/lib/inicio/publicas-store";
import { empezarOf, empezarPide, sinRepetir } from "@/lib/inicio/hoy";
import { loadEmpezar, loadInicioHoy, type InicioHoy } from "@/lib/inicio/hoy-store";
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
  const now = new Date();
  const year = defaultTopYear(mxToday(now));
  const [decks, juegosFresh, hoy, nuevo] = await Promise.all([
    getTonightDecks(userId),
    // Extras' door must never take Inicio down (FIL-I50-2): no dot is the fallback.
    loadJuegosNovedad(userId).catch(() => false),
    // The notice and «Hoy» never take Inicio down: a failure shows Reintentar in «Hoy» alone.
    loadInicioHoy(userId, now).catch((): InicioHoy => ({ aviso: null, boletos: null, diarias: null })),
    // «Para empezar» is extra: if it cannot be read, it is simply not shown.
    loadEmpezar(userId, year).catch(() => null),
  ]);
  const empezar = nuevo ? empezarOf({ platforms: decks.userPlatforms.length > 0 ? formatUserPlatformsList(decks.userPlatforms).replace(/ o (?!.* o )/, " y ") : "", year, ...nuevo }) : null;
  // Each thing is offered once (FIL-88): what «Para empezar» asks for is not repeated below it.
  const { aviso, boletos } = sinRepetir({ empezar, aviso: hoy.aviso, boletos: hoy.boletos, diarias: hoy.diarias });
  const mejorEnEmpezar = empezarPide(empezar, mejorEditHref(year));

  const top = (): ReactNode => {
    if (decks.userPlatforms.length === 0) {
      return (
        <MarquesinaVacia
          juegosFresh={juegosFresh}
          eyebrow="Falta un paso"
          line={sinPlataformasLine(decks.queueSize)}
          actionHref="/perfil#plataformas"
          actionLabel="Elegir plataformas"
        />
      );
    }

    const data = marquesinaOf(decks.lenses, decks.userPlatforms);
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

  return (
    <>
      {top()}
      <div className="mx-auto w-full max-w-lg">
        <ParaEmpezar empezar={empezar} />
      </div>
      <div data-inicio="hoy" className="mx-auto mt-6 w-full max-w-lg">
        <AvisoTuTurno aviso={aviso} />
        <HoyBoletos boletos={boletos} />
      </div>
      {/* Filmia's published lists (FIL-I85-7), right under «Hoy»: Hoy is mostly the one tanda, so the lists follow it. */}
      {/* Extra: with none, or a failed read, nothing is drawn. */}
      <Suspense fallback={null}>
        <ListasPublicasServer userId={userId} />
      </Suspense>
      {/* Top 10 en México and «Recién llegó» (FIL-I85-3): their own boundary, so the marquee never waits. */}
      {/* They depend on the platforms alone (FIL-88): an empty or warming deck no longer hides them. */}
      {decks.userPlatforms.length > 0 ? (
        <Suspense fallback={null}>
          <HoyActTwoServer userId={userId} userPlatforms={decks.userPlatforms} place="inicio" />
        </Suspense>
      ) : null}
      {/* The one list Inicio shows (FIL-I85-4). Its own boundary: a slow or failed read never holds the rest. */}
      <Suspense fallback={null}>
        <MejorDelAnoServer userId={userId} year={year} sinInvitar={mejorEnEmpezar} />
      </Suspense>
      <div className="mx-auto w-full max-w-lg">
        <DiariasHoy diarias={hoy.diarias} />
        <FinDeInicio />
      </div>
    </>
  );
};

const ListasPublicasServer = async ({ userId }: { userId: string }) => {
  const publicas = await loadPublicas(userId).catch(() => null);
  return publicas ? (
    <div className="mx-auto w-full max-w-lg">
      <ListasPublicas publicas={publicas} />
    </div>
  ) : null;
};

/** `sinInvitar`: «Para empezar» already asks for the top, so the invitation to start it is not drawn twice (FIL-88). */
const MejorDelAnoServer = async ({ userId, year, sinInvitar }: { userId: string; year: number; sinInvitar: boolean }) => {
  const data = await Promise.all([getUserYearTop(userId, year), getWatchedMoviesOfYear(userId, year)]).catch(() => null);
  if (!data) return null;
  const [top, watched] = data;
  const mejor = mejorOf({ year, top, watchedCount: watched.length });
  if (sinInvitar && mejor.kind === "invita") return null;
  return (
    <div className="mx-auto mt-8 w-full max-w-lg">
      <MejorDelAno mejor={mejor} />
    </div>
  );
};
