import Link from "next/link";
import { NavLabel } from "@/components/NavOriginTracker";
import { MayorFree } from "@/components/juegos/MayorFree";
import { Encabezado, Juego } from "@/components/juegos/piezas/Encabezado";
import { mxToday } from "@/lib/cine-core";
import { MAYOR_DAILY_PATH, MAYOR_ID, MAYOR_LENSES, parseMayorLens } from "@/lib/juegos/mayor/core";
import { readDailyMayor, readOpenFreeMayor, type MayorView } from "@/lib/juegos/mayor/store";
import { bestScoresByLens } from "@/lib/juegos/partidas";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Mayor o menor" } as const;

type MayorSearchParams = Record<string, string | string[] | undefined>;

/**
 * Mayor o menor, free streak (FIL-I52-2, FIL-I56-3, board Main): played until the first miss, with
 * a record per lens. The unfinished partida is picked up where it stopped. No dock while playing.
 */
/** «La diaria de hoy» in the end screen, only while today's is not finished. */
const DailyDoor = ({ daily }: { daily: MayorView | null }) => (
  <Link href={MAYOR_DAILY_PATH} className="jg-cierre-diaria jg-press" data-mayor="puerta-diaria">
    <span>
      <b>La diaria de hoy</b>
      <span>{daily ? `Llevas ${daily.answers.length} de ${daily.total}` : "Diez pares, los mismos para todos"}</span>
    </span>
    <em>{daily ? "Seguir" : "Jugar"}</em>
  </Link>
);

export default async function MayorPage({ searchParams }: { searchParams: Promise<MayorSearchParams> }) {
  const userId = await requireUserId();
  const params = await searchParams;
  const lens = parseMayorLens(params.lente) ?? "imdb";
  const [view, daily] = await Promise.all([
    readOpenFreeMayor(userId, lens).catch(() => undefined),
    readDailyMayor(userId, mxToday()).catch(() => null),
  ]);
  // After the partida exists, so its lens counts as played.
  const records = await bestScoresByLens(userId, MAYOR_ID).catch(() => new Map<string, { best: number; played: number }>());

  return (
    <>
      <NavLabel label="Mayor o menor" />
      {view !== undefined ? (
        <MayorFree
          key={`${lens}-${view?.partidaId ?? "nueva"}`}
          lens={lens}
          initialView={view}
          endExtra={daily?.finished ? undefined : <DailyDoor daily={daily} />}
          lensRecords={Object.fromEntries([...records].map(([id, record]) => [id, record.best]))}
        />
      ) : (
        <Juego data-mayor="sin-partida">
          <Encabezado titulo="Mayor o menor" detalle={MAYOR_LENSES[lens].short} />
          <main className="jg-sin">
            <p>No pudimos armar una partida ahora. Vuelve a intentarlo en un momento.</p>
            <Link href={`?lente=${lens}`} className="jg-cristal jg-press">
              Intentar de nuevo
            </Link>
          </main>
        </Juego>
      )}
    </>
  );
}
