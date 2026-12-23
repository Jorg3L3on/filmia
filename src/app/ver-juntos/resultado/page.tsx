import { redirect } from "next/navigation";
import { resolveRoomVoter } from "@/app/actions/ver-juntos";
import { AutoRefresh } from "@/components/ver-juntos/AutoRefresh";
import { OtraRondaButton } from "@/components/ver-juntos/OtraRondaButton";
import { OtraRondaGrupoButton } from "@/components/ver-juntos/OtraRondaGrupoButton";
import { PosterImage } from "@/components/PosterImage";
import { VER_JUNTOS_PATH, type RoomMatch } from "@/lib/ver-juntos/core";
import { loadGroupResult, type ScoredMatch } from "@/lib/ver-juntos/group-result-store";
import { yesLabel } from "@/lib/ver-juntos/group-result";
import { currentViewer } from "./resultado-view";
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
  if (sala) {
    const group = await loadGroupResult(sala, await currentViewer());
    if (group.state === "esperando") {
      redirect(`${VER_JUNTOS_PATH}/${group.mineFinished ? "espera" : "deslizar"}?sala=${sala}`);
    }
    if (group.state === "resultado") return <GroupResultado sala={sala} group={group} />;
  }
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

const withScoredLinks = (list: ScoredMatch[]) =>
  Promise.all(
    list.map(async (item) => {
      const ids = item.match.platformKey && item.match.tmdbId ? await titleWatchIds(item.match.kind, item.match.tmdbId) : null;
      return { ...item, href: matchHref(item.match.platformKey, item.match.kind, item.match.title, ids) };
    }),
  );

type ResultGroup = Extract<Awaited<ReturnType<typeof loadGroupResult>>, { state: "resultado" }>;

/** FIL-I94-3 · two levels: what everyone wants, then «Casi»; with no match, what pleased most. */
async function GroupResultado({ sala, group }: { sala: string; group: ResultGroup }) {
  const [everyone, casi, liked] = await Promise.all([withScoredLinks(group.everyone), withScoredLinks(group.casi), withScoredLinks(group.liked)]);
  const Card = ({ item, score }: { item: (typeof everyone)[number]; score: boolean }) => (
    <li className="flex gap-3 rounded-2xl border p-3" data-testid="vj-match">
      <div className="w-20 shrink-0 overflow-hidden rounded-xl">
        <PosterImage name={item.match.title} posterPath={item.match.posterPath} tmdbSize="w185" sizes="80px" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <p className="font-medium">{item.match.title}</p>
          <p className="text-xs opacity-70">{[item.match.year, score ? yesLabel(item) : null].filter(Boolean).join(" · ")}</p>
        </div>
        {item.href && item.match.platform ? (
          <a href={item.href} target="_blank" rel="noopener noreferrer" className="rounded-full border px-3 py-2 text-center text-sm">
            Abrir en {item.match.platform}
          </a>
        ) : (
          <p className="text-xs opacity-70">Ninguna plataforma que tengan todos la incluye en México.</p>
        )}
      </div>
    </li>
  );
  return (
    <main className="flex flex-col gap-4">
      <AutoRefresh />
      <h1 className="text-2xl font-semibold">Resultado</h1>
      {group.late ? (
        <p className="rounded-2xl border p-3 text-sm" data-testid="vj-late">
          El grupo siguió sin ti. Entra a la siguiente ronda para deslizar con todos.
        </p>
      ) : null}
      {everyone.length > 0 ? (
        <section className="flex flex-col gap-3" data-testid="vj-todos">
          <h2 className="text-sm opacity-70">{everyone.length === 1 ? "La quieren todos:" : `Las ${everyone.length} que quieren todos:`}</h2>
          <ul className="flex flex-col gap-3">
            {everyone.map((item) => (
              <Card key={item.match.cardId} item={item} score={false} />
            ))}
          </ul>
        </section>
      ) : (
        <section className="flex flex-col gap-3" data-testid="vj-ninguna">
          <p className="text-sm opacity-70">Esta vez nadie coincidió en todas. Estas fueron las que más gustaron:</p>
          <ul className="flex flex-col gap-3">
            {liked.map((item) => (
              <Card key={item.match.cardId} item={item} score />
            ))}
          </ul>
        </section>
      )}
      {casi.length > 0 ? (
        <section className="flex flex-col gap-3" data-testid="vj-casi">
          <h2 className="text-lg font-semibold">Casi</h2>
          <ul className="flex flex-col gap-3">
            {casi.map((item) => (
              <Card key={item.match.cardId} item={item} score />
            ))}
          </ul>
        </section>
      ) : null}
      <OtraRondaGrupoButton roomId={sala} round={group.round} label={group.late ? "Entrar a la siguiente ronda" : "Otra ronda de 20 tarjetas nuevas"} />
    </main>
  );
}
