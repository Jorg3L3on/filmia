import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PosterImage } from "@/components/PosterImage";
import { SharePage } from "@/components/share/SharePage";
import { shareMetadataBase } from "@/lib/share";
import { sharedTopAppHref } from "@/lib/share-app-href";
import { shareOgUrl } from "@/lib/share-card";
import { topRotulo, topTitulo } from "@/lib/share-top";
import { getSharedTop } from "@/lib/share-top-store";
import { tmdbPosterUrl } from "@/lib/tmdb-images";
import { posterFrame } from "@/lib/ui";

export const dynamic = "force-dynamic";

type ShareTopProps = { params: Promise<{ token: string }> };

export const generateMetadata = async ({ params }: ShareTopProps): Promise<Metadata> => {
  const { token } = await params;
  const base = await shareMetadataBase();
  const top = await getSharedTop(token);
  const robots = { index: false, follow: false };
  if (!top) {
    return { title: "Enlace no disponible", robots };
  }
  const title = topTitulo(top.year);
  const names = top.films.slice(0, 3).map((film, index) => `${index + 1}. ${film.name}`);
  const description = `${topRotulo(top.owner, top.films.length)}: ${names.join(" · ")}${top.films.length > 3 ? "…" : ""}`;
  return {
    metadataBase: base,
    title,
    description,
    robots,
    openGraph: { url: shareOgUrl(base, `/compartir/top/${token}`), title, description, type: "website", siteName: "Filmia" },
    twitter: { card: "summary_large_image", title, description },
  };
};

/** «Tu top del año» for whoever has the link (FIL-154): the same films, in the same order, as the image. */
export default async function ShareTopPage({ params }: ShareTopProps) {
  const { token } = await params;
  const [top, appHref] = await Promise.all([getSharedTop(token), sharedTopAppHref(token)]);
  const first = top?.films[0];
  if (!top || !first) {
    notFound();
  }

  return (
    <SharePage appHref={appHref} backdropSrc={tmdbPosterUrl(first.posterPath, "w780")}>
      <header className="space-y-2 text-center">
        <p className="text-base text-paper">{topRotulo(top.owner, top.films.length)}</p>
        <h1 className="font-serif text-[2.5rem] font-semibold leading-[1.02] tracking-[-0.03em] text-balance text-paper sm:text-6xl">
          {topTitulo(top.year)}
        </h1>
      </header>
      <ol className="grid w-full grid-cols-3 gap-x-3 gap-y-6">
        {top.films.map((film, index) => (
          <li key={`${index}-${film.name}`} className={index === 0 ? "col-span-3" : "min-w-0"}>
            <PosterImage
              name={film.name}
              posterPath={film.posterPath}
              className={`${posterFrame} ring-1 ring-white/20 ${index === 0 ? "mx-auto w-[58%] max-w-[260px]" : ""}`}
              priority={index < 4}
              sizes={index === 0 ? "260px" : "(max-width: 640px) 31vw, 200px"}
              tmdbSize={index === 0 ? "w500" : "w342"}
            />
            <p className={index === 0 ? "mt-3 flex items-center justify-center gap-3" : "mt-2 flex items-start gap-2"}>
              <span aria-hidden="true" className={`font-serif font-semibold leading-none tabular-nums text-paper ${index === 0 ? "text-5xl" : "text-2xl"}`}>
                {index + 1}
              </span>
              <span className={index === 0 ? "max-w-sm text-balance font-serif text-xl font-semibold leading-tight text-paper" : "line-clamp-3 min-w-0 pt-0.5 text-sm leading-snug text-paper"}>
                {film.name}
              </span>
            </p>
          </li>
        ))}
      </ol>
    </SharePage>
  );
}
