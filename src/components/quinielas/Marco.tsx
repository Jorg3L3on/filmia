import "@/components/juegos/portada/extras.css";
import "@/components/quinielas/quinielas.css";
import type { CSSProperties, ReactNode } from "react";
import { PersonAvatar } from "@/components/lists/PersonAvatar";
import { BackDisc } from "@/components/PageHeader";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";

/**
 * Every screen of a quiniela (FIL-137): the glass of Extras in the tint of its card there, with one
 * of the nominated posters blurred behind the top.
 */
export const Marco = ({ fondo, alta = false, className, children }: { fondo?: string | null; alta?: boolean; className?: string; children: ReactNode }) => (
  <div className={cn("ex qn", alta && "is-alta", className)} data-tinte="temporada">
    <div className="ex-ambiente" aria-hidden="true">
      {fondo ? <PosterImage name="" posterPath={fondo} ratio="fill" sizes="100vw" tmdbSize="w185" /> : null}
    </div>
    {children}
  </div>
);

export const Cabeza = ({ href, volver, titulo, sub, children }: { href: string; volver: string; titulo: string; sub?: ReactNode; children?: ReactNode }) => (
  <header className="ex-cabeza">
    <BackDisc href={href} label={volver} />
    <div>
      <h1 className="ex-sf">{titulo}</h1>
      {sub ? <p>{sub}</p> : null}
    </div>
    {children}
  </header>
);

/** Up to five nominated posters, held like a hand of cards. */
export const Abanico = ({ posters }: { posters: readonly string[] }) =>
  posters.length < 3 ? null : (
    <div className="qn-abanico" aria-hidden="true">
      {posters.slice(0, 5).map((posterPath, index, shown) => (
        <span key={posterPath} className="ex-poster" style={{ "--i": index - (shown.length - 1) / 2 } as CSSProperties}>
          <PosterImage name="" posterPath={posterPath} ratio="fill" sizes="82px" tmdbSize="w185" priority />
        </span>
      ))}
    </div>
  );

/** First names and a colour: no surname, no id. */
export type Cara = { hue: number; name: string };

const MAX_CARAS = 5;

export const Caras = ({ people }: { people: readonly Cara[] }) => {
  const shown = people.length > MAX_CARAS ? people.slice(0, MAX_CARAS - 1) : people;
  return (
    <span className="qn-caras" aria-hidden="true">
      {shown.map((person, index) => (
        <PersonAvatar key={index} person={person} />
      ))}
      {people.length > shown.length ? <span className="is-mas">+{people.length - shown.length}</span> : null}
    </span>
  );
};

export const Avance = ({ value, total, tono }: { value: number; total: number; tono?: "otro" | "puntos" }) => (
  <span className={cn("qn-avance", tono && `is-${tono}`)} aria-hidden="true">
    <span style={{ width: `${total > 0 ? (value / total) * 100 : 0}%` }} />
  </span>
);
