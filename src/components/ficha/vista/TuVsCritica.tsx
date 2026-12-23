import { CriticsPill } from "@/components/CriticsPill";

type TuVsCriticaProps = {
  name: string;
  rating: number | null;
  imdbRating: number | null;
  imdbHref: string | null;
  rtScore: number | null;
  metascore: number | null;
  awardLabel: string | null;
};

/** True when there is at least one outside score or award to set beside yours. */
export const hasCritica = (
  input: Pick<TuVsCriticaProps, "imdbRating" | "rtScore" | "metascore" | "awardLabel">,
): boolean =>
  input.imdbRating != null || input.rtScore != null || input.metascore != null || Boolean(input.awardLabel);

/** «Tú contra la crítica» (FIL-I95-2): your rating beside IMDb, Rotten Tomatoes, Metacritic and awards. */
export const TuVsCritica = ({ name, rating, imdbRating, imdbHref, rtScore, metascore, awardLabel }: TuVsCriticaProps) => {
  if (!hasCritica({ imdbRating, rtScore, metascore, awardLabel })) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-3" data-ficha-tu-vs-critica>
      {rating != null ? (
        <span
          className="inline-flex h-7 items-center gap-1.5 rounded-full bg-accent px-3 text-xs font-semibold text-ink"
          aria-label={`Tu calificación ${rating} de 10`}
        >
          Tú {rating}/10
        </span>
      ) : null}
      <CriticsPill name={name} imdbRating={imdbRating} imdbHref={imdbHref} rtScore={rtScore} metascore={metascore} />
      {awardLabel ? <span className="text-xs text-fog">{awardLabel}</span> : null}
    </div>
  );
};
