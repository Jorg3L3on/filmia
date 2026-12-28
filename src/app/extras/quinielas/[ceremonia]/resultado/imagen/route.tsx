import { ImageResponse } from "next/og";
import { ImagenFilas } from "@/components/quinielas/imagen-filas";
import { loadOgMark, OG_COLORS } from "@/components/share/og";
import { AWARDS } from "@/lib/quinielas/awards";
import { loadBallot } from "@/lib/quinielas/ballot-load";
import { getCeremony } from "@/lib/quinielas/ceremonies";
import { ceremonyInfo } from "@/lib/quinielas/hub-core";
import { getWinners } from "@/lib/quinielas/store";
import { nightSummary } from "@/lib/quinielas/view";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

const STORY = { width: 1080, height: 1920 };
const DOT = {
  y: "#d9ead0",
  n: "#f4d0c1",
  /** Announced without a vote of yours: neither right nor wrong. */
  o: "#8b939c",
  p: "rgba(240,242,244,0.12)",
};

/**
 * «Acerté 15 de 23» (FIL-I51-4): the signed-in person's result, or how they are doing mid-night, as
 * a 9:16 PNG for the share sheet. Private and never cached: it changes with every winner.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ ceremonia: string }> }) {
  const userId = await requireUserId();
  const file = getCeremony((await params).ceremonia);
  if (!file) {
    return new Response("No encontrado", { status: 404 });
  }
  const ceremony = ceremonyInfo(file);
  const accent = AWARDS[file.award].accent;
  const [{ categories, votes }, winners, mark] = await Promise.all([
    loadBallot(userId, file.id),
    getWinners(file.id),
    loadOgMark(),
  ]);
  const night = nightSummary(categories, votes, winners);
  const rows = categories.map((category, index) => {
    const state = night.marks[index] ?? "p";
    const winner = winners[category.id];
    return {
      id: category.id,
      label: state === "o" ? `${category.short} · Sin voto` : category.short,
      value: winner ? (category.nominees.find((nominee) => nominee.id === winner.nomineeId)?.name ?? "") : "por anunciar",
      dim: !winner,
      dot: DOT[state],
    };
  });

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: OG_COLORS.canvas,
          backgroundImage: `radial-gradient(circle at 50% 14%, ${accent}47, rgba(14,17,20,0) 52%)`,
          padding: "150px 80px 110px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", fontSize: 36, color: OG_COLORS.paper }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori renders plain <img>. */}
          <img src={mark} alt="" width={56} height={56} style={{ borderRadius: 14, marginRight: 18 }} />
          Filmia
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 44 }}>
          <div style={{ display: "flex", fontSize: 30, letterSpacing: 4, color: accent, textTransform: "uppercase" }}>
            {ceremony.title}
          </div>
          <div style={{ display: "flex", alignItems: "baseline", color: OG_COLORS.paper, marginTop: 8 }}>
            <span style={{ fontSize: 60, marginRight: 18 }}>{night.finished ? "Acerté" : "Voy"}</span>
            <span style={{ fontSize: 120, fontWeight: 700 }}>{night.hits}</span>
            <span style={{ fontSize: 60, color: OG_COLORS.fog, margin: "0 18px" }}>de</span>
            <span style={{ fontSize: 120, fontWeight: 700 }}>{night.finished ? night.total : night.announced}</span>
          </div>
          {night.finished ? null : (
            <div style={{ display: "flex", fontSize: 32, color: OG_COLORS.fog }}>faltan {night.remaining} categorías</div>
          )}
        </div>
        <ImagenFilas rows={rows} />
        <div style={{ display: "flex", justifyContent: "center", fontSize: 34, color: OG_COLORS.fog }}>
          ¿Y tú cuántas le atinaste? Juega en Filmia
        </div>
      </div>
    ),
    { ...STORY, headers: { "Cache-Control": "private, no-store" } },
  );
}
