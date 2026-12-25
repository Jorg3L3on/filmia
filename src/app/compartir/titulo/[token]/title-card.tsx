import { TITLE_KIND_LABEL } from "@/lib/labels";
import { excerpt } from "@/lib/share-card";
import type { SharedTitle } from "@/lib/share";
import { tmdbPosterUrl } from "@/lib/tmdb";
import { loadOgMark, OG_COLORS, OgFrame, OgPoster, ogPosterData } from "@/components/share/og";
import { jpegCard } from "@/components/share/og-jpeg";

/** The title card (FIL-I67-1): what WhatsApp shows for the link. Poster, name, year, short synopsis. */
export const titleCard = async (title: SharedTitle, cacheControl?: string) => {
  const meta = [title.year, TITLE_KIND_LABEL[title.kind]].filter(Boolean).join(" · ");
  const synopsis = excerpt(title.overview, 200);
  const [mark, poster] = await Promise.all([loadOgMark(), ogPosterData(tmdbPosterUrl(title.posterPath, "w500"))]);

  return jpegCard(
    <OgFrame mark={mark}>
      <OgPoster src={poster} name={title.name} width={310} />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, marginLeft: 56, justifyContent: "center" }}>
        {meta ? <div style={{ fontSize: 26, color: OG_COLORS.fog }}>{meta}</div> : null}
        <div
          style={{
            fontSize: title.name.length > 28 ? 54 : 68,
            lineHeight: 1.05,
            color: OG_COLORS.paper,
            fontWeight: 700,
            marginTop: 8,
            letterSpacing: -1,
          }}
        >
          {excerpt(title.name, 60)}
        </div>
        {synopsis ? (
          <div style={{ fontSize: 30, lineHeight: 1.35, color: OG_COLORS.paper, opacity: 0.88, marginTop: 28 }}>
            {synopsis}
          </div>
        ) : null}
      </div>
    </OgFrame>,
    // A card without its poster is never kept.
    poster || !title.posterPath ? cacheControl : undefined,
  );
};
