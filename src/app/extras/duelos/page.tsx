import Link from "next/link";
import { ElencoDe } from "@/components/juegos/monstruitos/Avatar";
import { PaginaExtras } from "@/components/juegos/portada/PaginaExtras";
import { MyRetosList, TeTocaBlock } from "@/components/juegos/RetosUi";
import { RETAR_PATH, RETO_JUEGOS, type RetoJuegoId } from "@/lib/juegos/retos/core";
import { gustosReadiness } from "@/lib/juegos/retos/gustos";
import { listMyRetos, listTeToca } from "@/lib/juegos/retos/store";
import { requireUserId } from "@/lib/session";
import { focusRing } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const metadata = { title: "Duelos" } as const;

const DuelRow = ({ juego, note }: { juego: RetoJuegoId; note?: string | null }) => (
  <li>
    <Link href={`${RETAR_PATH}?juego=${juego}`} className={focusRing} data-duelo={juego}>
      <span className="ex-gente-texto">
        <b>{RETO_JUEGOS[juego].name}</b>
        <span>{note ?? RETO_JUEGOS[juego].line}</span>
      </span>
      <span className="ex-vidrio ex-boton is-chico">Retar</span>
    </Link>
  </li>
);

/**
 * Duelos (FIL-I53, «Duelos» on the cartel): retos waiting for the person, the three duels to send,
 * and the person's latest retos. Everyone competes in one pool; nobody plays live.
 */
export default async function DuelosPage() {
  const userId = await requireUserId();
  const now = new Date();
  const [teToca, mine, gustos] = await Promise.all([
    listTeToca(userId, now).catch(() => []),
    listMyRetos(userId, now).catch(() => []),
    gustosReadiness(userId).catch(() => null),
  ]);
  const gustosNote = !gustos?.notas ? "Enciende «Usar mis notas en juegos» en Perfil para jugarlo." : gustos.missing;

  // What waits for the person is already on top: each duel shows once.
  const mios = mine.filter((item) => item.state !== "te-toca");

  return (
    <PaginaExtras tinte="duelos" titulo="Duelos" rotulo="Extras">
      <ElencoDe nombres={[...teToca.map((item) => item.fromName), ...mios.map((item) => item.otherName)]} />
      <TeTocaBlock items={teToca} now={now} />
      <section aria-labelledby="duelos-retar">
        <h2 id="duelos-retar" className="ex-sf ex-subtitulo">
          Uno contra uno
        </h2>
        <p className="ex-nota mb-2.5 mt-0.5">Juegas tú y le mandas lo mismo a alguien. Tiene 48 horas.</p>
        <ul className="ex-panel ex-gente">
          <DuelRow juego="mayor" />
          <DuelRow juego="trivia" />
          <DuelRow juego="gustos" note={gustosNote} />
        </ul>
      </section>
      {mios.length > 0 ? (
        <section aria-labelledby="duelos-mios">
          <h2 id="duelos-mios" className="ex-sf ex-subtitulo mb-2.5">
            Tus retos
          </h2>
          <MyRetosList items={mios} />
        </section>
      ) : null}
    </PaginaExtras>
  );
}
