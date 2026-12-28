import Link from "next/link";
import { PosterImage } from "@/components/PosterImage";
import { SagaWhereChip } from "@/components/ficha/saga/SagaWhere";
import { sectionTitleClass } from "@/components/ficha/section-title";
import { cn } from "@/lib/cn";
import type { loadGusto } from "@/lib/ficha-vista-sigue-store";
import { previewFichaHref } from "@/lib/title-preview";
import { focusRing } from "@/lib/ui";

/**
 * «Si te gustó» (FIL-I95-5): up to three films like this one that you can see on your own platforms
 * in Mexico (three across, two with very large letters), none you already watched and none the page shows above. With none, nothing is drawn.
 */
export default async function SiTeGusto({ gustoPromise }: { gustoPromise: ReturnType<typeof loadGusto> }) {
  const picks = await gustoPromise;
  if (picks.length === 0) {
    return null;
  }
  return (
    <section id="si-te-gusto" aria-labelledby="si-te-gusto-h" className="space-y-3" data-ficha-si-te-gusto>
      <h2 id="si-te-gusto-h" className={sectionTitleClass}>
        Si te gustó
      </h2>
      <ul className="ficha-panel grid grid-cols-[repeat(auto-fill,minmax(max(3.4rem,calc((100%-1.5rem)/3)),1fr))] gap-3">
        {picks.map((film) => (
          <li key={film.tmdbId} className="min-w-0 space-y-2" data-si-te-gusto-card>
            <Link href={previewFichaHref("MOVIE", film.tmdbId)} className={cn("block rounded-lg", focusRing)} aria-label={film.name}>
              <PosterImage name={film.name} posterPath={film.posterPath} className="rounded-lg" sizes="(max-width: 768px) 30vw, 160px" tmdbSize="w342" />
            </Link>
            <p className="break-words text-sm leading-tight text-paper">
              {film.name}
              {film.year ? <span className="text-fog"> · {film.year}</span> : null}
            </p>
            <SagaWhereChip where={film.where} />
          </li>
        ))}
      </ul>
    </section>
  );
}
