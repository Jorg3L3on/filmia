import { ImageResponse } from "next/og";
import { TITLE_KIND_LABEL } from "@/lib/labels";
import { excerpt } from "@/lib/share-card";
import { getSharedTitle } from "@/lib/share";
import { tmdbPosterUrl } from "@/lib/tmdb";
import { loadOgMark, OG_COLORS, OgFrame, OgPoster, ogImageSrc } from "@/components/share/og";

export const alt = "Película o serie en Filmia";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

/** The title card (FIL-I67-1): what WhatsApp shows for the link. Poster, name, year, short synopsis. */
export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const [title, mark] = await Promise.all([getSharedTitle((await params).token), loadOgMark()]);
  if (!title) {
    return new ImageResponse(<OgFrame mark={mark}>{null}</OgFrame>, size);
  }
  const meta = [title.year, TITLE_KIND_LABEL[title.kind]].filter(Boolean).join(" · ");
  const synopsis = excerpt(title.overview, 200);
  const poster = await ogImageSrc(tmdbPosterUrl(title.posterPath, "w500"));

  return new ImageResponse(
    (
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
      </OgFrame>
    ),
    size,
  );
}
