import Link from "next/link";
import type { ReactNode } from "react";
import { VerMas } from "@/components/juegos/piezas/VerMas";
import { ListaPeliculas, Resultado } from "@/components/juegos/Resultado";
import { PosterImage } from "@/components/PosterImage";
import { addDays, mxToday } from "@/lib/cine-core";
import { mxDayStart } from "@/lib/juegos/core";
import { dailyNumber, MAYOR_LENSES, MAYOR_PATH } from "@/lib/juegos/mayor/core";
import type { DailyResult } from "@/lib/juegos/mayor/store";

/** «9 h 12 min» until the next daily (midnight in Mexico City). */
export const untilNextDaily = (now: Date) => {
  const minutes = Math.max(1, Math.ceil((mxDayStart(addDays(mxToday(now), 1)).getTime() - now.getTime()) / 60_000));
  const hours = Math.floor(minutes / 60);
  return hours === 0 ? `${minutes} min` : `${hours} h ${minutes % 60} min`;
};

/** Mayor o menor's daily once played (FIL-I56-5, FIL-I96): the shared result, the films it asked about and the countdown to the next one. */
export const MayorDailyResult = ({ result, share, now = new Date() }: { result: DailyResult; share?: ReactNode; now?: Date }) => {
  const { view, table, streak, notYet, films } = result;
  const lens = MAYOR_LENSES[view.lens];
  /** Pair `i` hides film `i + 1`; with one film per step, film `i`. */
  const first = lens.shape === "single" ? 0 : 1;
  return (
    <Resultado
      nombre="Mayor o menor"
      detalle={`n.º ${dailyNumber(view.day ?? "")}`}
      volver={MAYOR_PATH}
      volverLabel="Volver a Mayor o menor"
      score={view.score}
      total={view.total}
      marks={view.answers}
      streak={streak}
      fondo={films.at(-1)?.posterPath ?? null}
      tabla={table}
      notYet={notYet}
      data-mayor="resultado"
      acciones={
        <>
          {share}
          {films.length > 0 ? (
            <VerMas label={`Ver las ${films.length}`} titulo={lens.label}>
              <ListaPeliculas
                films={films.map((film, index) => ({
                  name: film.name,
                  value: film.value,
                  ok: index < first ? undefined : view.answers[index - first],
                  imagen: <PosterImage name={film.name} posterPath={film.posterPath} ratio="fill" sizes="44px" tmdbSize="w185" />,
                }))}
              />
            </VerMas>
          ) : null}
        </>
      }
      pie={
        <p className="jg-resultado-sigue" data-mayor="siguiente">
          La siguiente, en {untilNextDaily(now)}. <Link href={MAYOR_PATH}>Jugar racha libre</Link>
        </p>
      }
    />
  );
};
