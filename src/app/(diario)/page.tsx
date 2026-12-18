import { redirect } from "next/navigation";
import { InicioEmpty, InicioMarqueeView } from "@/components/inicio/InicioMarqueeView";
import { InicioTop } from "@/components/inicio/InicioTop";
import { loadJuegosNovedad } from "@/lib/juegos/store";
import { buildMarquee } from "@/lib/inicio/marquee";
import { QUE_VER_PATH } from "@/lib/nav";
import { requireUserId } from "@/lib/session";
import { formatUserPlatformsList } from "@/lib/streaming-platforms";
import { getTonightDecks } from "@/lib/tonight-store";

export const dynamic = "force-dynamic";

type InicioSearchParams = Record<string, string | string[] | undefined>;

/** Params that used to open the deck at «/»: those links now land in Qué ver unchanged. */
const DECK_PARAMS = ["lente", "categoria", "carta", "tengo", "animo", "mode", "view", "month", "day", "kind", "platform", "sort", "minePlatforms", "seriesStatus"] as const;

/** Inicio: Extras and the avatar on top, then Qué ver with three posters of today's deck (FIL-I85-1). */
export default async function InicioPage({ searchParams }: { searchParams: Promise<InicioSearchParams> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of DECK_PARAMS) {
    const value = params[key];
    for (const item of Array.isArray(value) ? value : value ? [value] : []) {
      query.append(key, item);
    }
  }
  if (query.size > 0) {
    redirect(`${QUE_VER_PATH}?${query.toString()}`);
  }

  const userId = await requireUserId();
  const [decks, juegosFresh] = await Promise.all([
    getTonightDecks(userId),
    // Extras' door must never take Inicio down: no dot is the fallback.
    loadJuegosNovedad(userId).catch(() => false),
  ]);
  const marquee = decks.userPlatforms.length > 0 ? buildMarquee(decks) : null;

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-28 pt-6">
      <h1 className="sr-only">Inicio</h1>
      <InicioTop fresh={juegosFresh} />
      {marquee ? (
        <InicioMarqueeView marquee={marquee} nightEnds={decks.nightEnds} />
      ) : decks.userPlatforms.length === 0 ? (
        <InicioEmpty
          title="Elige tus plataformas"
          description="Tu mazo solo muestra lo incluido en tus suscripciones de México. Elígelas en Perfil."
          href="/perfil#plataformas"
          label="Elegir plataformas"
        />
      ) : decks.queueSize === 0 ? (
        <InicioEmpty
          title="Aún no hay nada en Quiero ver"
          description="Añade títulos desde Buscar o desde una ficha y tu mazo se armará solo."
          href="/buscar"
          label="Ir a Buscar"
        />
      ) : (
        <InicioEmpty
          title="Tu mazo está vacío"
          description={`Solo cuenta lo incluido en ${formatUserPlatformsList(decks.userPlatforms)}. Renta y compra no cuentan.`}
          href="/buscar"
          label="Buscar un título"
        />
      )}
    </div>
  );
}
