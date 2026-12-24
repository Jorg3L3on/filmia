import { NavLabel } from "@/components/NavOriginTracker";
import { DiariaResult, DiariaUnavailable } from "@/components/juegos/DiariaResult";
import { DiariaShareButton } from "@/components/juegos/DiariaShareButton";
import { LineaFinal, LineaGame } from "@/components/juegos/LineaGame";
import { VerMas } from "@/components/juegos/piezas/VerMas";
import { LINEA_ID, lineaMarks } from "@/lib/juegos/diarias/linea";
import { openLinea } from "@/lib/juegos/diarias/linea-store";
import { loadDiariaTable } from "@/lib/juegos/diarias/store";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Línea de tiempo · La diaria" } as const;

/**
 * Línea de tiempo (FIL-I54-2): eight films to place by year, three lives, the
 * same for every account. Once over, the page is the line as it ended and the day table.
 */
export default async function LineaPage() {
  const userId = await requireUserId();
  const now = new Date();
  const opened = await openLinea(userId, now).catch(() => null);

  const view = opened?.status === "ok" ? opened.view : null;

  return (
    <>
      <NavLabel label="Línea de tiempo" />
      {view?.finished ? (
        <DiariaResult
          id={LINEA_ID}
          day={view.day}
          score={view.score}
          total={view.total}
          marks={view.marks}
          fondo={view.line.at(-1)?.posterPath ?? null}
          table={await loadDiariaTable(userId, LINEA_ID, view.day, now)}
          acciones={
            <>
              <DiariaShareButton id={LINEA_ID} partidaId={view.partidaId} day={view.day} score={`${view.score} de ${view.total}`} marks={lineaMarks(view)} />
              <VerMas label="Ver tu línea" titulo="Tu línea">
                <LineaFinal line={view.line} />
              </VerMas>
            </>
          }
        />
      ) : view ? (
        <LineaGame key={view.partidaId} initialView={view} />
      ) : (
        <DiariaUnavailable id={LINEA_ID} failed={!opened} />
      )}
    </>
  );
}
