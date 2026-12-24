import { TrailerButton, type FichaTrailer } from "@/components/ficha/TrailerButton";

/** The trailer of a watched film, moved from the actions to the end of the ficha (FIL-I95). */
export const TrailerAlFinal = async ({
  trailerPromise,
  titleName,
}: {
  trailerPromise: Promise<FichaTrailer | null>;
  titleName: string;
}) => {
  const trailer = await trailerPromise;
  if (!trailer) {
    return null;
  }
  return (
    <div className="flex justify-center">
      <TrailerButton trailerKey={trailer.key} titleName={titleName} backdropSrc={trailer.backdropSrc} />
    </div>
  );
};
