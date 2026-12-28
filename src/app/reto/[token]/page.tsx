import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { answerLinkAsMayor } from "@/app/actions/retos";
import { Marcador } from "@/components/juegos/Marcador";
import { MayorGame } from "@/components/juegos/MayorGame";
import { Tira } from "@/components/juegos/piezas/Piezas";
import { MAYOR_LENSES } from "@/lib/juegos/mayor/core";
import { initialOf, retoOutcome, retoPath } from "@/lib/juegos/retos/core";
import { isLinkSender, linkAsMayorView, loadLinkReto } from "@/lib/juegos/retos/link";
import { getLiveSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Never indexed; the preview names no one. */
export const metadata: Metadata = {
  title: "Un reto de Mayor o menor · Filmia",
  description: "¿Llegas más lejos? Dos películas: ¿cuál tiene mejor nota?",
  robots: { index: false, follow: false },
};

type LinkPageProps = { params: Promise<{ token: string }> };

/**
 * `/reto/[token]` (FIL-I53-4, outside the session wall): a Mayor o menor reto for someone without
 * an account. They play the sender's sequence until the first miss and see the score against the
 * sender's first name; nothing about them is kept but the answers, tied to the token. An unknown
 * or expired token is a 404; the proxy caps opens per IP (429).
 */
export default async function LinkRetoPage({ params }: LinkPageProps) {
  const { token } = await params;
  const [view, user] = await Promise.all([loadLinkReto(token), getLiveSessionUser()]);
  if (!view) notFound();
  if (user) {
    const retoId = await isLinkSender(token, user.id);
    if (retoId) redirect(retoPath(retoId));
  }
  const lens = MAYOR_LENSES[view.lens];

  if (!view.finished) {
    return (
      <MayorGame
        initialView={linkAsMayorView(view)}
        answerAction={answerLinkAsMayor.bind(null, token)}
        rival={{ name: view.fromName, initial: initialOf(view.fromName), score: view.fromScore }}
        title={`${view.fromName} llegó a ${view.fromScore}`}
        backHref={user ? "/" : "/registro"}
        backLabel={user ? "Ir a Filmia" : "Conocer Filmia"}
      />
    );
  }

  const outcome = retoOutcome(view.fromScore, view.score);
  const headline = outcome === "to" ? `Le ganaste a ${view.fromName}` : outcome === "empate" ? "Empate: cayeron en el mismo par" : `${view.fromName} te ganó`;
  return (
    <Marcador
      juego="Mayor o menor"
      detalle={lens.short}
      titular={headline}
      volver={user ? "/" : "/registro"}
      volverLabel={user ? "Ir a Filmia" : "Conocer Filmia"}
      yo={{ name: "Tú", score: String(view.score), marks: view.answers }}
      rival={{ name: view.fromName, score: String(view.fromScore), marks: [] }}
      festejo={`enlace-${token.slice(0, 8)}`}
      gana={outcome === "to" ? "yo" : outcome === "from" ? "rival" : null}
      data-reto-enlace="resultado"
      data-desenlace={outcome}
      acciones={
        user ? (
          <Link href="/extras/duelos" className="jg-cristal jg-press">
            Ir a Duelos
          </Link>
        ) : (
          <div className="jg-final-duelo-invita" data-reto-enlace="invitacion">
            <h2 className="jg-sf">¿Revancha?</h2>
            <p>
              Con una cuenta en Filmia puedes retar a {view.fromName} cuando quieras, jugar la diaria y llevar tus películas. No guardamos nada tuyo de este reto, solo el marcador.
            </p>
            <Link href="/registro" className="jg-cristal jg-press">
              Crear mi cuenta
            </Link>
            <Link href="/login" className="jg-vidrio jg-press">
              Ya tengo cuenta
            </Link>
          </div>
        )
      }
    >
      <ul className="jg-final-duelo-tiras">
        <li>
          <span>Tu racha</span>
          <Tira results={view.answers} total={view.answers.length} label={`${view.score} seguidos`} />
        </li>
      </ul>
    </Marcador>
  );
}
