import Link from "next/link";
import { PosterImage } from "@/components/PosterImage";
import { Carton } from "@/components/juegos/Carton";
import { AvatarDe, ElencoDe } from "@/components/juegos/monstruitos/Avatar";
import { PaginaExtras } from "@/components/juegos/portada/PaginaExtras";
import { cn } from "@/lib/cn";
import { mxToday } from "@/lib/cine-core";
import { fichaHref } from "@/lib/ficha-session";
import { BINGO_PATH, bingoCardOf, daysLeftInMonth, lineName, nearestLine } from "@/lib/juegos/bingo/core";
import { loadBingo, suggestForSquare } from "@/lib/juegos/bingo/store";
import { monthName } from "@/lib/juegos/estrenos/core";
import { requireUserId } from "@/lib/session";
import { previewFichaHref } from "@/lib/title-preview";
import { focusRing } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const metadata = { title: "Bingo del mes" } as const;

type BingoSearchParams = Record<string, string | string[] | undefined>;

/**
 * Bingo del mes (FIL-I55-2, board G-1-bingo): nine squares, the same for everyone, ticked by the
 * films the person logs with a date this month. Computed on read; nothing is written.
 */
export default async function BingoPage({ searchParams }: { searchParams: Promise<BingoSearchParams> }) {
  const userId = await requireUserId();
  const params = await searchParams;
  const now = new Date();
  const today = mxToday(now);
  const view = await loadBingo(userId, now);
  const ticked = view.squares.map((square) => square.ticked);
  const nearest = nearestLine(ticked);

  // The selected square: the one asked for, else the first free one on the nearest line.
  const asked = Number(typeof params.casilla === "string" ? params.casilla : Number.NaN);
  const fallback = nearest?.line.find((index) => !ticked[index]) ?? view.squares.findIndex((square) => !square.ticked);
  const selected = Number.isInteger(asked) && asked >= 0 && asked < view.squares.length ? asked : fallback;
  const selectedSquare = selected >= 0 ? view.squares[selected] : undefined;
  const wantsSuggestions = params.ver === "1" && selectedSquare && !selectedSquare.ticked;
  const suggestions = wantsSuggestions ? await suggestForSquare(userId, bingoCardOf(view.month)[selected]!, now).catch(() => []) : [];

  const status =
    view.mine.lines > 0
      ? `Llevas ${view.mine.lines === 1 ? "una línea" : `${view.mine.lines} líneas`}.`
      : nearest
        ? nearest.missing === 1
          ? `Te falta una para ${lineName(nearest.line)}.`
          : `Te faltan ${nearest.missing} para ${lineName(nearest.line)}.`
        : "";
  const daysLeft = daysLeftInMonth(today);

  const quien = view.table.filter((row) => !row.me).map((row) => row.name);

  return (
    <PaginaExtras
      tinte="bingo"
      titulo={`Bingo de ${monthName(view.month)}`}
      nav="Bingo del mes"
      rotulo={`Entre todos · ${daysLeft === 1 ? "último día" : `quedan ${daysLeft} días`}`}
    >
      <ElencoDe nombres={quien} />
      <Carton
        elegida={selected}
        casillas={view.squares.map((square) => ({
          id: square.id,
          index: square.index,
          label: square.label,
          ticked: square.ticked,
          film: square.film ? { name: square.film.name, posterPath: square.film.posterPath, href: fichaHref(square.film.titleId) } : null,
        }))}
      />

      {selectedSquare && !selectedSquare.ticked ? (
        wantsSuggestions ? (
          <section id="que-ver" aria-labelledby="bingo-que-ver" className="scroll-mt-4">
            <h2 id="bingo-que-ver" className="ex-sf ex-subtitulo">
              Qué ver para «{selectedSquare.label}»
            </h2>
            {suggestions.length > 0 ? (
              <ul className="ex-pelis">
                {suggestions.map((film) => (
                  <li key={film.catalogId}>
                    <Link href={previewFichaHref(film.kind, film.tmdbId)} className={focusRing}>
                      <span className="ex-poster relative aspect-[2/3]">
                        <PosterImage name={film.name} posterPath={film.posterPath} sizes="120px" tmdbSize="w185" ratio="fill" />
                      </span>
                      <b>{film.name}</b>
                      {film.year ? <span>{film.year}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ex-nota mt-1">No encontramos una que no hayas visto. Busca la tuya en Buscar.</p>
            )}
          </section>
        ) : (
          <Link
            href={`${BINGO_PATH}?casilla=${selected}&ver=1#que-ver`}
            replace
            scroll={false}
            className={cn("ex-cristal ex-boton is-libre w-full", focusRing)}
            data-bingo="que-ver"
          >
            Qué ver para «{selectedSquare.label}»
          </Link>
        )
      ) : null}

      <p className="ex-nota">Se tachan solas cuando registras una película con fecha de este mes; cada película tacha una casilla. {status}</p>

      {view.table.length > 0 ? (
        <section aria-labelledby="bingo-tabla">
          <h2 id="bingo-tabla" className="ex-sf ex-subtitulo mb-2.5">
            Quién lleva más
          </h2>
          <ol className="ex-panel ex-gente">
            {view.table.map((row) => (
              <li key={row.userId} className="is-fila" data-bingo-row={row.me ? "me" : "other"}>
                <span className="ex-sf ex-num ex-gente-lugar">{row.place}</span>
                <AvatarDe nombre={row.name} yo={row.me} />
                <span className="ex-gente-texto">
                  <b>{row.name}</b>
                  {row.lines > 0 ? <span>{row.lines === 1 ? "1 línea" : `${row.lines} líneas`}</span> : null}
                </span>
                <span className="ex-sf ex-num ex-gente-puntos">
                  {row.squares}
                  <small> de 9</small>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <p className="ex-panel is-texto">Nadie ha tachado una casilla este mes. Registra una película con fecha y empiezas tú.</p>
      )}
    </PaginaExtras>
  );
}
