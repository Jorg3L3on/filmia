import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PosterImage } from "@/components/PosterImage";
import { SharePage } from "@/components/share/SharePage";
import { TITLE_KIND_LABEL } from "@/lib/labels";
import { excerpt, shareOgUrl } from "@/lib/share-card";
import { getSharedTitle, shareMetadataBase } from "@/lib/share";
import { previewFichaHref } from "@/lib/title-preview";
import { tmdbBackdropUrl } from "@/lib/tmdb";
import { posterFrame } from "@/lib/ui";

export const dynamic = "force-dynamic";

type ShareTitleProps = { params: Promise<{ token: string }> };

const NOT_FOUND: Metadata = {
  title: "Enlace no disponible",
  robots: { index: false, follow: false },
};

export const generateMetadata = async ({ params }: ShareTitleProps): Promise<Metadata> => {
  const { token } = await params;
  const base = await shareMetadataBase();
  const title = await getSharedTitle(token);
  if (!title) {
    return NOT_FOUND;
  }
  const meta = [title.year, TITLE_KIND_LABEL[title.kind]].filter(Boolean).join(" · ");
  const heading = title.year ? `${title.name} (${title.year})` : title.name;
  const description = excerpt(title.overview, 180) || `${meta ? `${meta} ` : ""}en Filmia.`;
  return {
    metadataBase: base,
    title: heading,
    description,
    robots: { index: false, follow: false },
    openGraph: { url: shareOgUrl(base, `/compartir/titulo/${token}`), title: heading, description, type: "website", siteName: "Filmia" },
    twitter: { card: "summary_large_image", title: heading, description },
  };
};

/** Public, read-only title page (FIL-I67-1): poster, name, year, short synopsis; nothing personal. */
export default async function ShareTitlePage({ params }: ShareTitleProps) {
  const title = await getSharedTitle((await params).token);
  if (!title) {
    notFound();
  }
  const meta = [title.year, TITLE_KIND_LABEL[title.kind]].filter(Boolean).join(" · ");
  const overview = excerpt(title.overview, 320);

  return (
    <SharePage backdropSrc={title.backdropPath ? tmdbBackdropUrl(title.backdropPath, "w1280") : null} hideFooter>
      <article className="flex w-full flex-col items-center gap-5 text-center">
        <div className="w-[52vw] max-w-[220px]">
          <PosterImage
            name={title.name}
            posterPath={title.posterPath}
            className={`${posterFrame} shadow-[0_28px_64px_rgba(0,0,0,0.72)] ring-1 ring-white/10`}
            priority
            sizes="(max-width: 640px) 52vw, 220px"
            tmdbSize="w500"
          />
        </div>
        <header className="space-y-1.5">
          {meta ? <p className="text-[13px] text-fog">{meta}</p> : null}
          <h1 className="font-serif text-[2.25rem] leading-[1.05] tracking-[-0.02em] text-paper sm:text-5xl">
            {title.name}
          </h1>
          {title.originalName && title.originalName !== title.name ? (
            <p className="text-[13px] text-fog">{title.originalName}</p>
          ) : null}
        </header>
        {overview ? (
          <p className="max-w-prose text-pretty font-serif text-lg leading-relaxed text-paper/90">{overview}</p>
        ) : null}
        <Link
          href={previewFichaHref(title.kind, title.tmdbId)}
          className="inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-semibold text-ink transition hover:bg-accent-hover"
        >
          Abrir en Filmia
        </Link>
      </article>
    </SharePage>
  );
}
