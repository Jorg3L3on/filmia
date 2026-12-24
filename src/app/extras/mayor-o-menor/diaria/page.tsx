import Link from "next/link";
import { NavLabel } from "@/components/NavOriginTracker";
import { MayorDailyResult } from "@/components/juegos/MayorDailyResult";
import { MayorGame } from "@/components/juegos/MayorGame";
import { MayorShareButton } from "@/components/juegos/MayorShareButton";
import { Encabezado, Juego } from "@/components/juegos/piezas/Encabezado";
import { MAYOR_PATH } from "@/lib/juegos/mayor/core";
import { loadDailyResult, openDailyMayor } from "@/lib/juegos/mayor/store";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "La diaria · Mayor o menor" } as const;

/**
 * La diaria (FIL-I52-3): ten pairs, the same for every account on a Mexico City
 * day, one attempt played to the tenth. Once over, the page is the result and the day table.
 */
export default async function MayorDailyPage() {
  const userId = await requireUserId();
  const now = new Date();
  const opened = await openDailyMayor(userId, now).catch(() => null);

  return (
    <>
      <NavLabel label="La diaria" />
      {opened?.status === "ok" && opened.view.finished ? (
        <MayorDailyResult
          result={await loadDailyResult(userId, opened.view, now)}
          now={now}
          share={
            <MayorShareButton
              partidaId={opened.view.partidaId}
              day={opened.view.day ?? ""}
              lens={opened.view.lens}
              answers={opened.view.answers}
            />
          }
        />
      ) : opened?.status === "ok" ? (
        <MayorGame key={opened.view.partidaId} initialView={opened.view} />
      ) : (
        <Juego data-mayor="sin-diaria">
          <Encabezado titulo="Mayor o menor" detalle="La diaria" volver={MAYOR_PATH} volverLabel="Volver a Mayor o menor" />
          <main className="jg-sin">
            <p>
              {opened
                ? "Hoy no hay suficientes películas conocidas para armar la diaria. Mañana lo intentamos otra vez."
                : "No pudimos abrir la diaria ahora. Vuelve a intentarlo en un momento."}
            </p>
            <Link href={MAYOR_PATH} className="jg-cristal jg-press">
              Jugar racha libre
            </Link>
          </main>
        </Juego>
      )}
    </>
  );
}
