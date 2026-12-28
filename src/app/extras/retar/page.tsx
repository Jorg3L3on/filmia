import Link from "next/link";
import { notFound } from "next/navigation";
import { ElencoDe } from "@/components/juegos/monstruitos/Avatar";
import { Tira } from "@/components/juegos/piezas/Piezas";
import { PaginaExtras } from "@/components/juegos/portada/PaginaExtras";
import "@/components/juegos/juegos.css";
import { RetoPicker } from "@/components/juegos/RetoPicker";
import { cn } from "@/lib/cn";
import { MAYOR_LENSES, parseMayorLens } from "@/lib/juegos/mayor/core";
import { DUELOS_PATH, parseRetoJuego, RETO_JUEGOS } from "@/lib/juegos/retos/core";
import { gustosEligible, gustosReadiness } from "@/lib/juegos/retos/gustos";
import { readSendableMayor } from "@/lib/juegos/retos/mayor";
import { listRetables } from "@/lib/juegos/retos/store";
import { requireUserId } from "@/lib/session";
import { focusRing } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const metadata = { title: "Retar a alguien" } as const;

type RetarSearchParams = Record<string, string | string[] | undefined>;

/**
 * «Retar a alguien» (FIL-I53-1, board Comp-3-reto): pick the person among those one already shares a
 * list, a quiniela group or a duel with (never every account). With a
 * finished free streak of Mayor o menor the reto goes out as it is; a duel opens for the sender
 * to play first.
 */
export default async function RetarPage({ searchParams }: { searchParams: Promise<RetarSearchParams> }) {
  const userId = await requireUserId();
  const params = await searchParams;
  const juego = parseRetoJuego(params.juego);
  if (!juego) notFound();
  const partidaParam = typeof params.partida === "string" ? params.partida : null;
  const sendable = juego === "mayor" && partidaParam ? await readSendableMayor(userId, partidaParam) : null;
  if (partidaParam && !sendable) notFound();
  const lens = sendable?.lens ?? parseMayorLens(params.lente) ?? "imdb";

  if (juego === "gustos") {
    const readiness = await gustosReadiness(userId);
    if (!readiness.notas || readiness.missing) {
      return (
        <div className="tanda-screen">
          <PaginaExtras tinte="duelos" titulo="Retar a alguien" rotulo={RETO_JUEGOS.gustos.name} volver={DUELOS_PATH} volverLabel="Volver a Duelos">
            <div className="ex-panel is-texto flex flex-col gap-4" data-retos="gustos-falta">
              {!readiness.notas ? (
                <>
                  <p>
                    Este duelo usa tus notas: quien juegue contigo verá, de dos en dos y después de contestar, qué calificación le pusiste a cada película.
                  </p>
                  <Link href="/perfil#tu-filmia" className={cn("ex-cristal ex-boton is-libre", focusRing)}>
                    Encender «Usar mis notas en juegos»
                  </Link>
                </>
              ) : (
                <p>{readiness.missing} Hacen falta 14 películas con nota tuya para armar siete pares.</p>
              )}
            </div>
          </PaginaExtras>
        </div>
      );
    }
  }

  const people = await listRetables(userId, new Date(), juego === "gustos" ? gustosEligible : undefined);

  return (
    <div className="tanda-screen">
      <PaginaExtras
        tinte="duelos"
        titulo="Retar a alguien"
        rotulo={juego === "mayor" ? `Mayor o menor · ${MAYOR_LENSES[lens].short}` : RETO_JUEGOS[juego].name}
        volver={DUELOS_PATH}
        volverLabel="Volver a Duelos"
      >
        <ElencoDe nombres={people.map((person) => person.name)} />
        {sendable ? (
          <div className="ex-panel is-texto flex items-center gap-4" data-retos="racha">
            <span className="ex-sf ex-num ex-racha">{sendable.score}</span>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <b className="font-semibold text-white">Tu racha a vencer</b>
              <Tira results={sendable.answers} label={`${sendable.score} aciertos seguidos`} />
              <span className="ex-nota">Va a jugar los mismos pares que tú, en el mismo orden.</span>
            </div>
          </div>
        ) : (
          <p className="ex-lema">
            {juego === "mayor"
              ? "Juegas una racha nueva y, cuando falles, le llega a quien elijas: los mismos pares, en el mismo orden."
              : juego === "trivia"
                ? "Contestas cinco preguntas y le llegan las mismas a quien elijas."
                : "Adivinas cuál de siete pares le gustó más a esa persona; después le toca adivinar los tuyos."}
          </p>
        )}
        <RetoPicker juego={juego} people={people} partidaId={sendable?.partida.id ?? null} lens={lens} />
      </PaginaExtras>
    </div>
  );
}
