import { NavLabel } from "@/components/NavOriginTracker";
import { DetalleGame } from "@/components/juegos/DetalleGame";
import { DiariaResult, DiariaUnavailable } from "@/components/juegos/DiariaResult";
import { DiariaShareButton } from "@/components/juegos/DiariaShareButton";
import { VerMas } from "@/components/juegos/piezas/VerMas";
import { ListaPeliculas } from "@/components/juegos/Resultado";
import { PosterImage } from "@/components/PosterImage";
import { DETALLE_ID, detalleMarks } from "@/lib/juegos/diarias/detalle";
import { openDetalle } from "@/lib/juegos/diarias/detalle-store";
import { loadDiariaTable } from "@/lib/juegos/diarias/store";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Detalle · La diaria" } as const;

/**
 * Detalle (FIL-I54-1): three posters a day, each from a crop that opens in six
 * steps, the same for every account. Once over, the page is the result and the day table.
 */
export default async function DetallePage() {
  const userId = await requireUserId();
  const now = new Date();
  const opened = await openDetalle(userId, now).catch(() => null);

  const view = opened?.status === "ok" ? opened.view : null;

  return (
    <>
      <NavLabel label="Detalle" />
      {view?.finished ? (
        <DiariaResult
          id={DETALLE_ID}
          day={view.day}
          score={view.score}
          total={view.total}
          marks={view.posters.map((poster) => poster.status === "solved")}
          fondo={view.posters.at(-1)?.reveal?.posterPath ?? null}
          table={await loadDiariaTable(userId, DETALLE_ID, view.day, now)}
          acciones={
            <>
              <DiariaShareButton id={DETALLE_ID} partidaId={view.partidaId} day={view.day} score={`${view.score} de ${view.total}`} marks={detalleMarks(view)} />
              <VerMas label={`Ver los ${view.posters.length}`} titulo="Los pósters de hoy">
                <ListaPeliculas
                  films={view.posters.map((poster) => ({
                    name: poster.reveal?.name ?? "Película",
                    value: poster.status === "solved" ? `+${poster.points}` : "0",
                    ok: poster.status === "solved",
                    imagen: <PosterImage name={poster.reveal?.name ?? ""} posterPath={poster.reveal?.posterPath ?? null} ratio="fill" sizes="44px" tmdbSize="w185" />,
                  }))}
                />
              </VerMas>
            </>
          }
        />
      ) : view ? (
        <DetalleGame key={view.partidaId} initialView={view} />
      ) : (
        <DiariaUnavailable id={DETALLE_ID} failed={!opened} />
      )}
    </>
  );
}
