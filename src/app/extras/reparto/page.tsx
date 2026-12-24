import { NavLabel } from "@/components/NavOriginTracker";
import { DiariaResult, DiariaUnavailable } from "@/components/juegos/DiariaResult";
import { DiariaShareButton } from "@/components/juegos/DiariaShareButton";
import { VerMas } from "@/components/juegos/piezas/VerMas";
import { RepartoCast, RepartoGame } from "@/components/juegos/RepartoGame";
import { PosterImage } from "@/components/PosterImage";
import { REPARTO_ID, repartoMarks } from "@/lib/juegos/diarias/reparto";
import { openReparto } from "@/lib/juegos/diarias/reparto-store";
import { loadDiariaTable } from "@/lib/juegos/diarias/store";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Reparto misterioso · La diaria" } as const;

/**
 * Reparto misterioso (FIL-I54-3): one film a day from its cast, the least known
 * first, six tries, the same for every account. Once over, the answer and the day table.
 */
export default async function RepartoPage() {
  const userId = await requireUserId();
  const now = new Date();
  const opened = await openReparto(userId, now).catch(() => null);

  const view = opened?.status === "ok" ? opened.view : null;

  return (
    <>
      <NavLabel label="Reparto misterioso" />
      {view?.finished ? (
        <DiariaResult
          id={REPARTO_ID}
          day={view.day}
          score={view.score}
          total={view.total}
          marks={view.marks}
          fondo={view.answer?.posterPath ?? null}
          table={await loadDiariaTable(userId, REPARTO_ID, view.day, now)}
          acciones={
            <>
              <DiariaShareButton id={REPARTO_ID} partidaId={view.partidaId} day={view.day} score={`${view.score} de ${view.total}`} marks={repartoMarks(view)} />
              <VerMas label="Ver el reparto" titulo={view.answer?.name ?? "El reparto"}>
                <RepartoCast view={view} />
              </VerMas>
            </>
          }
        >
          <div className="jg-resultado-era" data-reparto="respuesta">
            <span className="jg-linea-mini">
              <PosterImage name={view.answer?.name ?? ""} posterPath={view.answer?.posterPath ?? null} ratio="fill" sizes="64px" tmdbSize="w185" />
            </span>
            <p>
              <b>
                {view.answer?.name ?? "Película"}
                {view.answer?.year ? ` (${view.answer.year})` : ""}
              </b>
              {view.solved ? `La sacaste en el intento ${view.tries}.` : "No salió esta vez."}
            </p>
          </div>
        </DiariaResult>
      ) : view ? (
        <RepartoGame key={view.partidaId} initialView={view} />
      ) : (
        <DiariaUnavailable id={REPARTO_ID} failed={!opened} />
      )}
    </>
  );
}
