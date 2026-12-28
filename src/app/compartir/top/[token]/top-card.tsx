import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { loadOgMark, OG_COLORS, ogPosterData } from "@/components/share/og";
import { jpegCard, OG_SIZE } from "@/components/share/og-jpeg";
import { excerpt } from "@/lib/share-card";
import { filasDelTop, TOP_IMAGE_INCOMPLETE, topRotulo, topTitulo } from "@/lib/share-top";
import type { SharedTop } from "@/lib/share-top-store";
import { tmdbPosterUrl } from "@/lib/tmdb";

/**
 * The image of «Tu top del año» (FIL-154): the person's number one fills the top like a cinema
 * poster and melts into its own light, and places 2 to 10 stand under it, each over its number so
 * no poster's own title is covered. Everything that matters stays between y 250 and 1684: Instagram
 * draws over the rest of a story.
 */
const STORY = { width: 1080, height: 1920 };
const HERO_HEIGHT = 1620;
const HERO_TOP = -60;
const MARGIN = 64;
const INNER = STORY.width - MARGIN * 2;
const BOTTOM = 1684;
const GAP = 16;
const NUMBER = 56;
const ROW_GAP = 14;
/** Rotulo, year, number one, and the air between them. */
const HEAD = 48 + 8 + 126 + 26 + 152 + 34;

const SERIF = "Fraunces, Fraunces Ext";
const SANS = "Geist, Geist Ext";

const FONTS = [
  { name: "Fraunces", weight: 600 as const, read: () => readFile(join(process.cwd(), "src/assets/fonts/fraunces-latin.ttf")) },
  { name: "Fraunces Ext", weight: 600 as const, read: () => readFile(join(process.cwd(), "src/assets/fonts/fraunces-latin-ext.ttf")) },
  { name: "Geist", weight: 500 as const, read: () => readFile(join(process.cwd(), "src/assets/fonts/geist-latin.ttf")) },
  { name: "Geist Ext", weight: 500 as const, read: () => readFile(join(process.cwd(), "src/assets/fonts/geist-latin-ext.ttf")) },
];

const loadFonts = () => Promise.all(FONTS.map(async ({ name, weight, read }) => ({ name, weight, data: await read() })));

type Film = { name: string; src: string | null };

const jpegUrl = (bytes: Buffer) => `data:image/jpeg;base64,${bytes.toString("base64")}`;
const bytesOf = (dataUrl: string) => Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");

const loadFilms = async (top: SharedTop, heroSize: "w500" | "w780") => {
  const films = await Promise.all(
    top.films.map(async ({ name, posterPath }, index): Promise<Film> => ({
      name,
      src: await ogPosterData(tmdbPosterUrl(posterPath, index ? "w342" : heroSize)),
    })),
  );
  return { films, complete: films.every((film, index) => film.src || !top.films[index]!.posterPath) };
};

/** Where the text starts on the story: the more films, the higher. */
export const storyHead = (count: number) => {
  const rows = filasDelTop(count);
  const height = rows.reduce((sum, n, index) => sum + tileWidth(n, rows.length) * 1.5 + NUMBER + (index ? ROW_GAP : 0), 0);
  return Math.round(BOTTOM - HEAD - height);
};

const tileWidth = (inRow: number, rows: number) => Math.floor(Math.min(rows > 1 ? 226 : 300, (INNER - (inRow - 1) * GAP) / inRow));

const canvas = (stops: [number, number][], { width, height }: { width: number; height: number }, horizontal = false) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="${horizontal ? 1 : 0}" y2="${horizontal ? 0 : 1}">${stops
      .map(([at, alpha]) => `<stop offset="${at}" stop-color="${OG_COLORS.canvas}" stop-opacity="${alpha}"/>`)
      .join("")}</linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`,
  );

/** The number one's own colour, out of focus: what the page of the app has behind the same top. */
const light = async (hero: Buffer, { width, height }: { width: number; height: number }) =>
  sharp(await sharp(hero).resize(Math.round(width / 12), Math.round(height / 12), { fit: "cover" }).blur(12).modulate({ saturation: 1.3 }).toBuffer())
    .resize(width, height, { kernel: "cubic" })
    .toBuffer();

/**
 * Behind the text the art is darkened until white text passes 4.5 on any poster, a white one
 * included; `head` is where the text starts.
 */
export const storyBackground = async (hero: Buffer, head: number) => {
  const { width, height } = STORY;
  const at = (y: number) => Math.min(1, Math.max(0, y / height));
  const fade = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="${at(head - 260)}" stop-color="#fff"/><stop offset="${at(Math.min(head + 170, HERO_HEIGHT + HERO_TOP - 4))}" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#m)"/></svg>`,
  );
  const poster = await sharp(hero)
    .resize(width, HERO_HEIGHT, { fit: "cover" })
    .extract({ left: 0, top: -HERO_TOP, width, height: HERO_HEIGHT + HERO_TOP })
    .extend({ bottom: height - HERO_HEIGHT - HERO_TOP, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .composite([{ input: fade, blend: "dest-in" }])
    .png()
    .toBuffer();
  return sharp(await light(hero, STORY))
    .composite([
      { input: poster },
      {
        input: canvas(
          [
            [0, 0.18],
            [at(Math.min(200, head - 330)), 0],
            [at(head - 320), 0],
            [at(head - 10), 0.68],
            [at(head + 170), 0.74],
            [1, 0.86],
          ],
          STORY,
        ),
      },
    ])
    .jpeg({ quality: 92, chromaSubsampling: "4:4:4" })
    .toBuffer();
};

const Marca = ({ mark, size }: { mark: string; size: number }) => (
  <div style={{ display: "flex", alignItems: "center", fontFamily: SERIF, fontSize: size, color: OG_COLORS.paper }}>
    {/* eslint-disable-next-line @next/next/no-img-element -- Satori renders plain <img>. */}
    <img src={mark} alt="" width={size * 1.25} height={size * 1.25} style={{ borderRadius: size * 0.3, marginRight: size * 0.36 }} />
    Filmia
  </div>
);

/** A poster with its rim of light, or a glass plate with the title when there is no poster. */
const Poster = ({ film, width, radius }: { film: Film; width: number; radius: number }) => {
  const height = width * 1.5;
  const box = { position: "absolute", left: 0, top: 0, width, height, borderRadius: radius } as const;
  return (
    <div style={{ display: "flex", position: "relative", width, height, borderRadius: radius, boxShadow: "0 18px 40px rgba(0,0,0,0.5)" }}>
      {film.src ? (
        // eslint-disable-next-line @next/next/no-img-element -- Satori renders plain <img>.
        <img src={film.src} alt="" width={width} height={height} style={{ ...box, objectFit: "cover" }} />
      ) : (
        <div
          style={{
            ...box,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: width * 0.09,
            backgroundColor: "#262d34",
            backgroundImage: "linear-gradient(180deg, rgba(255,255,255,0.12), rgba(255,255,255,0.02))",
            color: OG_COLORS.paper,
            fontFamily: SERIF,
            fontSize: width * 0.13,
            lineHeight: 1.15,
            textAlign: "center",
          }}
        >
          {excerpt(film.name, 42)}
        </div>
      )}
      <div style={{ ...box, display: "flex", border: "2px solid rgba(255,255,255,0.24)" }} />
    </div>
  );
};

const Lugar = ({ film, rank, width, radius, size }: { film: Film; rank: number; width: number; radius: number; size: number }) => (
  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width }}>
    <Poster film={film} width={width} radius={radius} />
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", height: size * 1.12, fontFamily: SERIF, fontSize: size, lineHeight: 1, color: OG_COLORS.paper }}>{rank}</div>
  </div>
);

/** Places 2 to 10 in rows, each poster with its rank. */
const Filas = ({ films, widthOf, radius, size, gap, rowGap, justify }: { films: Film[]; widthOf: (inRow: number, rows: number) => number; radius: number; size: number; gap: number; rowGap: number; justify: "center" | "flex-start" }) => {
  const rows = filasDelTop(films.length);
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {rows.map((inRow, row) => {
        const from = 1 + rows.slice(0, row).reduce((sum, n) => sum + n, 0);
        return (
          <div key={row} style={{ display: "flex", justifyContent: justify, gap, marginTop: row ? rowGap : 0 }}>
            {films.slice(from, from + inRow).map((film, index) => (
              <Lugar key={index} film={film} rank={from + index + 1} width={widthOf(inRow, rows.length)} radius={radius} size={size} />
            ))}
          </div>
        );
      })}
    </div>
  );
};

/** The 9:16 image «Compartir» sends. */
export const topStory = async (top: SharedTop, cacheControl?: string) => {
  const [{ films, complete }, mark, fonts] = await Promise.all([loadFilms(top, "w780"), loadOgMark(), loadFonts()]);
  const first = films[0]!;
  const head = storyHead(films.length);
  const background = first.src ? jpegUrl(await storyBackground(bytesOf(first.src), head)) : null;
  const title = excerpt(first.name, 66);
  return jpegCard(
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", backgroundColor: OG_COLORS.canvas, color: OG_COLORS.paper, fontFamily: SANS }}>
      {background ? (
        // eslint-disable-next-line @next/next/no-img-element -- Satori renders plain <img>.
        <img src={background} alt="" width={STORY.width} height={STORY.height} style={{ position: "absolute", left: 0, top: 0 }} />
      ) : (
        <div style={{ position: "absolute", left: 0, top: 0, width: STORY.width, height: STORY.height, display: "flex", backgroundImage: "radial-gradient(circle at 50% 12%, rgba(255,255,255,0.2), rgba(14,17,20,0) 60%)" }} />
      )}
      {first.src ? null : (
        <div style={{ position: "absolute", left: 0, right: 0, top: Math.max(130, head - 480), display: "flex", justifyContent: "center" }}>
          <Poster film={first} width={280} radius={24} />
        </div>
      )}
      <div style={{ position: "absolute", left: MARGIN, top: head, width: INNER, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", height: 48, justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", fontSize: 38 }}>{topRotulo(top.owner, films.length)}</div>
          <Marca mark={mark} size={38} />
        </div>
        <div style={{ display: "flex", height: 126, marginTop: 8, fontFamily: SERIF, fontSize: 126, lineHeight: 1, letterSpacing: "-0.035em" }}>{topTitulo(top.year)}</div>
        <div style={{ display: "flex", alignItems: "center", height: 152, marginTop: 26, marginBottom: 34 }}>
          <div style={{ display: "flex", fontFamily: SERIF, fontSize: 190, lineHeight: 0.8 }}>1</div>
          <div style={{ display: "flex", flex: 1, marginLeft: 28, fontFamily: SERIF, fontSize: title.length > 40 ? 54 : 62, lineHeight: 1.06, letterSpacing: "-0.02em" }}>{title}</div>
        </div>
        <Filas films={films} widthOf={tileWidth} radius={18} size={50} gap={GAP} rowGap={ROW_GAP} justify="center" />
      </div>
    </div>,
    complete ? cacheControl : undefined,
    { ...STORY, fonts, headers: complete ? undefined : { [TOP_IMAGE_INCOMPLETE]: "1" } },
  );
};

const OG_POSTER = 336;
const ogTileWidth = (inRow: number, rows: number) => (rows > 1 ? Math.min(114, Math.floor((680 - (inRow - 1) * 14) / inRow)) : Math.min(180, Math.floor((680 - (inRow - 1) * 14) / inRow)));

/** The link's preview: the same art lying down, 1200×630. */
export const topOg = async (top: SharedTop) => {
  const [{ films }, mark, fonts] = await Promise.all([loadFilms(top, "w500"), loadOgMark(), loadFonts()]);
  const first = films[0]!;
  const background = first.src
    ? jpegUrl(
        await sharp(await light(bytesOf(first.src), OG_SIZE))
          .composite([{ input: canvas([[0, 0.62], [0.4, 0.74], [1, 0.84]], OG_SIZE, true) }])
          .jpeg({ quality: 90 })
          .toBuffer(),
      )
    : null;
  return jpegCard(
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", alignItems: "center", backgroundColor: OG_COLORS.canvas, color: OG_COLORS.paper, fontFamily: SANS }}>
      {background ? (
        // eslint-disable-next-line @next/next/no-img-element -- Satori renders plain <img>.
        <img src={background} alt="" width={OG_SIZE.width} height={OG_SIZE.height} style={{ position: "absolute", left: 0, top: 0 }} />
      ) : null}
      <div style={{ display: "flex", marginLeft: 56 }}>
        <Poster film={first} width={OG_POSTER} radius={22} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", marginLeft: 56, width: 700 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", fontSize: 26 }}>{topRotulo(top.owner, films.length)}</div>
          <Marca mark={mark} size={26} />
        </div>
        <div style={{ display: "flex", marginTop: 4, marginBottom: 20, fontFamily: SERIF, fontSize: 80, lineHeight: 1, letterSpacing: "-0.03em" }}>{topTitulo(top.year)}</div>
        {films.length > 1 ? (
          <Filas films={films} widthOf={ogTileWidth} radius={10} size={28} gap={14} rowGap={8} justify="flex-start" />
        ) : (
          <div style={{ display: "flex", fontFamily: SERIF, fontSize: 48, lineHeight: 1.08 }}>{excerpt(first.name, 60)}</div>
        )}
      </div>
    </div>,
    undefined,
    { ...OG_SIZE, fonts },
  );
};
