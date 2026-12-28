import "@/components/ver-juntos/ver-juntos.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addSuggestionToList, chooseTonight, clearTonight } from "@/app/actions/juntos";
import { EmptyState } from "@/components/EmptyState";
import { NavLabel } from "@/components/NavOriginTracker";
import { PageHeader } from "@/components/PageHeader";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
import { PersonAvatar } from "@/components/lists/PersonAvatar";
import { FilterTabs } from "@/components/juntos/FilterTabs";
import { JuntosResults, JuntosView } from "@/components/juntos/JuntosView";
import { TonightForm } from "@/components/juntos/TonightForm";
import { WatchingToggle } from "@/components/juntos/WatchingToggle";
import { juntosHref, type JuntosFilter } from "@/components/juntos/view";
import { cn } from "@/lib/cn";
import { canWatchTogether, deciders, parseWatching } from "@/lib/group-access";
import { chosenOfList, loadWatchTogether, type GroupView } from "@/lib/group-store";
import { getListAccess } from "@/lib/list-access";
import { getListPeople } from "@/lib/list-invites";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { personFirstName } from "@/lib/person-avatar";
import { joinEs } from "@/lib/tonight/score";

export const dynamic = "force-dynamic";

export const metadata = { title: "Qué vemos juntos" } as const;

const parseFilter = (value: string | string[] | undefined): JuntosFilter => {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "lista" || raw === "nuevas" ? raw : "todas";
};

const runtime = (minutes: number | null) => {
  if (!minutes) {
    return null;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours === 0 ? `${rest} min` : rest === 0 ? `${hours} h` : `${hours} h ${rest}`;
};

/**
 * `/listas/[id]/juntos` (FIL-I19-3, canvas 2 · 1·2–1·6): what the people watching
 * tonight should see, in order and with the why. Owner and editors only, on
 * lists with at least one editor; readers and outsiders get a 404.
 */
export default async function WatchTogetherPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ven?: string | string[]; filtro?: string | string[]; plataformas?: string | string[] }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const access = await getListAccess(id);
  if (!access) {
    notFound();
  }
  const people = await getListPeople(id);
  if (!canWatchTogether(access.list, access.role, people)) {
    notFound();
  }
  const { list, userId } = access;
  const filter = parseFilter(query.filtro);
  // «Ver en otras plataformas» (canvas 1·6): keep films none of them can stream, flagged.
  const anyPlatform = (Array.isArray(query.plataformas) ? query.plataformas[0] : query.plataformas) === "todas";
  const candidates = deciders(people);
  const watchingIds = parseWatching(query.ven, people);
  const enough = watchingIds.length >= 2;
  const [data, chosen] = await Promise.all([
    enough ? loadWatchTogether(id, watchingIds, people, userId, { anyPlatform }) : Promise.resolve(null),
    chosenOfList(id),
  ]);

  // «a Leo y a ti»: the viewer is «ti», everyone gets their own «a».
  const watchingNames = (() => {
    const names = candidates
      .filter((person) => watchingIds.includes(person.id))
      .sort((a, b) => Number(a.id === userId) - Number(b.id === userId))
      .map((person) => (person.id === userId ? "ti" : personFirstName(person.name)));
    return names.length > 1 ? `${names.slice(0, -1).join(", a ")} y a ${names.at(-1)}` : (names[0] ?? "");
  })();

  const picks =
    data?.result.status === "ok"
      ? data.result.picks.filter((pick) =>
          filter === "lista" ? pick.inList : filter === "nuevas" ? !pick.inList : true,
        )
      : [];

  return (
    <JuntosView
      listId={list.id}
      candidates={candidates.map((person) => person.id)}
      current={{ watching: watchingIds, filter, anyPlatform }}
      className="mx-auto w-full max-w-xl space-y-6 py-2"
    >
      <NavLabel label={`Listas · ${list.name} · Qué vemos juntos`} />
      <PageHeader
        title="Qué vemos juntos"
        description={
          enough
            ? `Ordenadas por lo que les gusta a ${watchingIds.length === candidates.length ? `los ${watchingIds.length}` : watchingNames}`
            : `«${list.name}»`
        }
        backHref={`/listas/${list.id}`}
        backLabel={list.name}
      />

      <section aria-labelledby="ven-hoy" className="space-y-2">
        <h2 id="ven-hoy" className="text-sm font-medium uppercase tracking-[0.18em] text-[#c3cad0]">
          Ven hoy
        </h2>
        <div className="flex flex-wrap gap-2">
          {candidates.map((person) => (
            <WatchingToggle key={person.id} personId={person.id} label={person.id === userId ? "Tú" : personFirstName(person.name)}>
              <PersonAvatar person={person} size={28} />
            </WatchingToggle>
          ))}
        </div>
      </section>

      {chosen ? (
        <div className="vj-panel is-elegida flex items-center gap-3 p-3">
          <div className="w-11 shrink-0 overflow-hidden rounded-lg">
            <PosterImage name={chosen.name} posterPath={chosen.posterPath} tmdbSize="w185" sizes="44px" />
          </div>
          <p className="min-w-0 flex-1 text-sm text-paper">
            <span className="block text-sm text-[#d3d9de]">Vamos con esta</span>
            <span className="block font-serif text-lg leading-tight">{chosen.name}</span>
          </p>
          <TonightForm action={clearTonight.bind(null, list.id)} idleLabel="Ya no" pendingLabel="Quitando…" failed="No se pudo quitar" />
        </div>
      ) : null}

      <JuntosResults className="space-y-6">
      {!enough ? (
        <EmptyState
          title="Elige al menos a 2"
          description="«Qué vemos juntos» cruza los gustos de quienes ven hoy. Toca a quién falta."
        />
      ) : data?.result.status === "few_ratings" ? (
        <EmptyState
          title="Todavía no los conocemos bien"
          description={`${joinEs(data.cold.map((person) => (person.id === userId ? "Tú" : person.name)))} ${
            data.cold.length > 1 ? "han" : data.cold[0]?.id === userId ? "has" : "ha"
          } calificado pocas películas. Con unas cuantas más, Filmia puede adivinar qué les gusta a ${
            watchingIds.length === 2 ? "los 2" : `los ${watchingIds.length}`
          }.`}
          actionHref={`/listas/${list.id}`}
          actionLabel="Ver solo la lista"
        />
      ) : data?.result.status === "no_platform" ? (
        <EmptyState
          title="Nada en sus plataformas"
          description="Lo que mejor les queda no está hoy en sus plataformas en México. Puedes ver en otras plataformas o cambiar quién ve hoy arriba."
          actionHref={juntosHref(list.id, { watching: watchingIds, filter, anyPlatform: true })}
          actionLabel="Ver en otras plataformas"
        />
      ) : data?.result.status === "ok" ? (
        <>
          <p className="text-sm text-[#c3cad0]">
            {data.ratedTotal} calificaciones · {data.listCount} en la lista
            {data.sharedPlatforms.length > 0
              ? ` · ${data.sharedPlatforms.length === 1 ? "1 plataforma" : `${data.sharedPlatforms.length} plataformas`} en común`
              : ""}
          </p>
          {data.cold.length > 0 ? (
            <p className="vj-panel px-4 py-3 text-sm text-paper">
              {joinEs(data.cold.map((person) => (person.id === userId ? "Tú" : person.name)))}{" "}
              {data.cold.length > 1 ? "aún no tienen" : "aún no tiene"} suficientes calificaciones: no entra en el orden.
            </p>
          ) : null}
          {data.result.relaxed ? (
            <p className="vj-panel px-4 py-3 text-sm text-paper">
              A alguien no le va a encantar ninguna; estas son las que menos le cuestan.
            </p>
          ) : null}
          {anyPlatform ? (
            <p className="text-sm text-[#c3cad0]">
              Incluye lo que no está en sus plataformas.{" "}
              <Link href={juntosHref(list.id, { watching: watchingIds, filter, anyPlatform: false })} replace scroll={false} className="vidrio-toque relative font-semibold text-paper underline underline-offset-4">
                Solo sus plataformas
              </Link>
            </p>
          ) : null}
          {data.result.platformsUnknown ? (
            <p className="text-sm text-[#c3cad0]">
              Nadie de los que ven hoy marcó sus plataformas: no filtramos por dónde verla.{" "}
              <Link href="/perfil" className="vidrio-toque relative font-semibold text-paper underline underline-offset-4">
                Mis plataformas
              </Link>
            </p>
          ) : null}

          <FilterTabs />


          {picks.length === 0 ? (
            <EmptyState
              title={filter === "lista" ? "Nada de la lista" : "Sin sugerencias nuevas"}
              description="Con este filtro no queda nada. Prueba con «Todas»."
              actionHref={juntosHref(list.id, { watching: watchingIds, filter: "todas", anyPlatform })}
              actionLabel="Ver todas"
            />
          ) : (
            <ol className="space-y-3">
              {picks.map((pick, index) => (
                <PickRow key={pick.catalogId} pick={pick} rank={index + 1} listId={list.id} hero={index === 0} />
              ))}
            </ol>
          )}
        </>
      ) : null}
      </JuntosResults>
    </JuntosView>
  );
}

const PickRow = ({ pick, rank, listId, hero }: { pick: GroupView; rank: number; listId: string; hero: boolean }) => {
  const { film } = pick;
  const meta = [film.year, film.director, runtime(film.runtimeMinutes)].filter(Boolean).join(" · ");
  return (
    <li
      className={cn("vj-panel p-3", film.chosen && "is-elegida")}
    >
      <div className="flex gap-3">
        <Link
          href={`/titulos/${film.catalogId}`}
          className={cn("shrink-0 self-start overflow-hidden rounded-xl", hero ? "w-24" : "w-16")}
          aria-label={`Abrir ${film.name}`}
        >
          <PosterImage name={film.name} posterPath={film.posterPath} tmdbSize={hero ? "w342" : "w185"} sizes={hero ? "96px" : "64px"} />
        </Link>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-lg text-[#c3cad0] tabular-nums">{rank}</span>
            <Link href={`/titulos/${film.catalogId}`} className={cn("vidrio-toque relative min-w-0 font-serif leading-tight text-paper", hero ? "text-2xl" : "text-xl")}>
              {film.name}
            </Link>
          </div>
          {meta ? <p className="text-sm text-[#c3cad0]">{meta}</p> : null}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="vj-etiqueta">{pick.inList ? "En la lista" : "Sugerencia nueva"}</span>
            {pick.platforms.map((platform) => (
              <span key={platform} className="inline-flex items-center gap-1.5 text-sm text-[#c3cad0]">
                <PlatformLogo platform={platform} size={18} />
                {PLATFORM_SERVICE_LABEL[platform]}
              </span>
            ))}
            {pick.offPlatforms
              ? pick.availableOn.map((platform) => (
                  <span key={platform} className="inline-flex items-center gap-1.5 text-sm text-[#c3cad0] opacity-80">
                    <PlatformLogo platform={platform} size={18} />
                    {PLATFORM_SERVICE_LABEL[platform]}
                  </span>
                ))
              : null}
            {pick.offPlatforms ? (
              <span className="text-sm text-[#c3cad0]">
                {pick.availableOn.length > 0 ? "· no la tienen" : "No está en sus plataformas"}
              </span>
            ) : null}
          </div>
          <ul className="space-y-0.5 text-sm text-paper/90">
            {pick.reasons.map((reason) => (
              <li key={reason.text}>{reason.text}</li>
            ))}
            {film.addedBySelf ? (
              <li className="text-[#c3cad0]">La agregaste tú</li>
            ) : film.addedBy ? (
              <li className="text-[#c3cad0]">La agregó {film.addedBy}</li>
            ) : null}
          </ul>
          {pick.vetoedBy.length > 0 ? (
            <p className="text-sm text-[#c3cad0]">A alguien le queda lejos de su gusto.</p>
          ) : null}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        {pick.inList ? null : (
          <TonightForm
            action={addSuggestionToList.bind(null, listId, film.catalogId)}
            idleLabel="A la lista"
            pendingLabel="Agregando…"
            failed="No se pudo agregar"
          />
        )}
        {film.chosen ? (
          // The pick stays where it is in the order (UX-15): marked, with a way to change it.
          <>
            <span className="vj-etiqueta">Esta noche ✓</span>
            <TonightForm action={clearTonight.bind(null, listId)} idleLabel="Cambiar" pendingLabel="Quitando…" failed="No se pudo cambiar" />
          </>
        ) : (
          <TonightForm
            action={chooseTonight.bind(null, listId, film.catalogId)}
            idleLabel="Vamos con esta"
            pendingLabel="Marcando…"
            failed="No se pudo marcar"
            main
          />
        )}
      </div>
    </li>
  );
};
