import { StarScore } from "@/components/ficha/StarScore";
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
        <span className="vidrio inline-flex h-7 items-center gap-1.5 px-3 text-sm font-semibold">
          Tú <StarScore rating={rating} />
        </span>
      ) : null}
      <CriticsPill name={name} imdbRating={imdbRating} imdbHref={imdbHref} rtScore={rtScore} metascore={metascore} />
      {awardLabel ? <span className="text-sm text-fog">{awardLabel}</span> : null}
    </div>
  );
};
