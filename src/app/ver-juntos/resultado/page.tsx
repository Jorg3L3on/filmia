import { redirect } from "next/navigation";
import { resolveRoomVoter } from "@/app/actions/ver-juntos";
import { AutoRefresh } from "@/components/ver-juntos/AutoRefresh";
import { OtraRondaButton } from "@/components/ver-juntos/OtraRondaButton";
import { PosterImage } from "@/components/PosterImage";
import { VER_JUNTOS_PATH, type RoomMatch } from "@/lib/ver-juntos/core";
import { loadRoomResult, loadRoomStatus } from "@/lib/ver-juntos/match-store";
import { matchHref } from "@/lib/ver-juntos/match";
import { titleWatchIds } from "@/lib/watch-ids";

export const dynamic = "force-dynamic";
export const metadata = { title: "Resultado · Ver juntos" } as const;

const withLinks = (matches: RoomMatch[]) =>
  Promise.all(
    matches.map(async (match) => {
      const ids = match.platformKey && match.tmdbId ? await titleWatchIds(match.kind, match.tmdbId) : null;
      return { match, href: matchHref(match.platformKey, match.kind, match.title, ids) };
    }),
  );

/** The result once both finished (FIL-I68-5): compatibility, what matched and where to watch it together. */
export default async function ResultadoPage({ searchParams }: { searchParams: Promise<{ sala?: string }> }) {
  const { sala } = await searchParams;
  const voter = sala ? await resolveRoomVoter(sala) : null;
  const status = sala && voter ? await loadRoomStatus(sala, voter) : null;
  if (!sala || !status) {
    return (
      <main className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">Resultado</h1>
        <p className="rounded-2xl border p-4 text-sm">No encontramos esta sala. Abre el enlace de invitación otra vez.</p>
      </main>
    );
  }
  if (status.state === "votando") redirect(`${VER_JUNTOS_PATH}/deslizar?sala=${sala}`);
  if (status.state !== "resultado") redirect(`${VER_JUNTOS_PATH}/espera?sala=${sala}`);
  const result = await loadRoomResult(sala);
  if (!result) redirect(`${VER_JUNTOS_PATH}/espera?sala=${sala}`);
  const [matches, closest] = await Promise.all([withLinks(result.matches), withLinks(result.closest)]);
  const shown = matches.length > 0 ? matches : closest;
  return (
    <main className="flex flex-col gap-4">
      <AutoRefresh />
      <h1 className="text-2xl font-semibold">Resultado</h1>
      {result.compatibility != null ? (
        <p className="text-sm" data-testid="vj-compat">
          <span className="text-4xl font-semibold">{result.compatibility}%</span> de compatibilidad
        </p>
      ) : null}
      <p className="text-sm opacity-70">
        {matches.length > 0
          ? matches.length === 1
            ? "Les gustó esta:"
            : `Les gustaron estas ${matches.length}:`
          : "Esta vez no coincidieron en ninguna. Estas son las más cercanas para intentar:"}
      </p>
      <ul className="flex flex-col gap-3">
        {shown.map(({ match, href }) => (
          <li key={match.cardId} className="flex gap-3 rounded-2xl border p-3" data-testid="vj-match">
            <div className="w-20 shrink-0 overflow-hidden rounded-xl">
              <PosterImage name={match.title} posterPath={match.posterPath} tmdbSize="w185" sizes="80px" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div>
                <p className="font-medium">{match.title}</p>
                <p className="text-xs opacity-70">{match.year ?? ""}</p>
              </div>
              {href && match.platform ? (
                <a href={href} target="_blank" rel="noopener noreferrer" className="rounded-full border px-3 py-2 text-center text-sm">
                  Abrir en {match.platform}
                </a>
              ) : (
                <p className="text-xs opacity-70">Ninguna plataforma que tengan los dos la incluye en México.</p>
              )}
            </div>
          </li>
        ))}
      </ul>
      <OtraRondaButton roomId={sala} />
    </main>
  );
}
