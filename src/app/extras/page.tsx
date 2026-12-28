import "@/components/juegos/portada/extras.css";
import { NavLabel } from "@/components/NavOriginTracker";
import { BackDisc } from "@/components/PageHeader";
import { PosterImage } from "@/components/PosterImage";
import { JuegosSeen } from "@/components/juegos/JuegosSeen";
import { untilNextDaily } from "@/components/juegos/MayorDailyResult";
import { Diarias } from "@/components/juegos/portada/Diarias";
import { ListaJuegos, type Fila } from "@/components/juegos/portada/ListaJuegos";
import { EnTemporada, VerJuntos } from "@/components/juegos/portada/Par";
import { Parte } from "@/components/juegos/portada/Parte";
import { diasLabel, TarjetaArriba, tinteDe } from "@/components/juegos/portada/TarjetaArriba";
import { Boletos } from "@/components/juegos/portada/Trazos";
import { mxToday } from "@/lib/cine-core";
import { getNowShowing } from "@/lib/cine";
import { BINGO_ID } from "@/lib/juegos/bingo/core";
import { loadBingo } from "@/lib/juegos/bingo/store";
import { DAILY_JUEGO_IDS, DUELOS_ID, JUEGOS, LIGA_ID, portadaOf, TANDA_ID } from "@/lib/juegos/core";
import { ESTRENOS_ID } from "@/lib/juegos/estrenos/core";
import { countOpenWithoutForecast } from "@/lib/juegos/estrenos/store";
import { ordinal } from "@/lib/juegos/liga/core";
import { ligaSummaryFor } from "@/lib/juegos/liga/store";
import { dayStreak, MAYOR_ID, MAYOR_PATH } from "@/lib/juegos/mayor/core";
import { bestScoresByLens, finishedDailyDays } from "@/lib/juegos/partidas";
import { portadaListas, temporadaDe, type JuegoEnLista } from "@/lib/juegos/portada";
import { ahoraJuegoId, juegaAhora, loadRetoPosters } from "@/lib/juegos/portada-ahora";
import { conRonda, loadDiariaPortada, ordenarDiarias, tituloDiarias } from "@/lib/juegos/portada-diarias";
import { listTeToca } from "@/lib/juegos/retos/store";
import { epochLabel, epochsOfDay, tandaDayOf } from "@/lib/juegos/tanda/core";
import { readTanda } from "@/lib/juegos/tanda/store";
import { getSeason } from "@/lib/quinielas/store";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Extras" } as const;

type JuegosSearchParams = Record<string, string | string[] | undefined>;

/** «Sábado 14 de noviembre». */
const dateLabelOf = (day: string) => {
  const label = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1).replace(",", "");
};

/** «4 ene». */
const shortDayOf = (day: string) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`)).replace(".", "");

/** One line per game in the lists, short enough to fit next to its state on a phone. */
const LINEA_CORTA: Record<string, string> = {
  duelos: "Reta a alguien",
  grupo: "En la tele o con teléfonos",
  "asi-le-pusieron": "De 3 a 8, con sus teléfonos",
  "a-poco-existe": "Inventa y adivina, con teléfonos",
  estrenos: "¿Qué nota tendrá?",
  bingo: "Se tacha con lo que ves",
  liga: "Suma todo, cada lunes",
  muro: "Toca las que viste",
};

type Estado = Pick<Fila, "estado" | "fresco">;

/**
 * Extras (FIL-I50-2, redrawn in FIL-104): today's daily to play right on the page, the other dailies
 * with how each one went, Ver juntos, and the rest of the games in two lists. Reached only from Hoy.
 * Reading it never starts a game nor calls TMDB's API.
 */
export default async function JuegosPage({ searchParams }: { searchParams: Promise<JuegosSearchParams> }) {
  const userId = await requireUserId();
  const params = await searchParams;
  const now = new Date();
  const today = mxToday(now);
  const portada = portadaOf(JUEGOS, today);
  const listas = portadaListas(portada, DAILY_JUEGO_IDS);
  const playableIds = new Set(portada.playable.map((juego) => juego.id));
  const has = (id: string) => playableIds.has(id);
  const desde = typeof params.desde === "string" ? params.desde : null;

  const [diarias, days, teToca, tanda, records, estrenosOpen, bingo, liga, cartelera] = await Promise.all([
    Promise.all(listas.diarias.map((juego) => loadDiariaPortada(juego, userId, today, now))),
    Promise.all(listas.diarias.map((juego) => finishedDailyDays(userId, juego.id).catch(() => [] as string[]))),
    listTeToca(userId, now).catch(() => []),
    // Only today's tanda counts; reading never deals (FIL-I80-3).
    readTanda(userId, now).catch(() => null),
    has(MAYOR_ID) ? bestScoresByLens(userId, MAYOR_ID).catch(() => null) : null,
    has(ESTRENOS_ID) ? countOpenWithoutForecast(userId, now).catch(() => null) : null,
    has(BINGO_ID) ? loadBingo(userId, now).catch(() => null) : null,
    has(LIGA_ID) ? ligaSummaryFor(userId, now).catch(() => null) : null,
    getNowShowing(3).catch(() => []),
  ]);

  const answered = tanda?.cards.filter((card) => card.answer).length ?? 0;
  const total = tanda?.cards.length ?? 0;
  const jugables = conRonda(diarias);
  const ahora = juegaAhora({ teToca, diarias: jugables, everPlayed: days.some((played) => played.length > 0) || answered > 0 });
  const retoPosters = ahora.kind === "reto" ? await loadRetoPosters(ahora.retos[0]!).catch(() => []) : [];
  const racha = { played: diarias.filter((diaria) => diaria.state === "played").length, total: jugables.length || diarias.length, days: dayStreak(days.flat(), today) };
  const countdown = untilNextDaily(now);

  // Once the day is closed the card on top already lists every result.
  const arribaId = ahoraJuegoId(ahora);
  const otras = ahora.kind === "cerrado" && jugables.length === diarias.length ? [] : ordenarDiarias(diarias.filter((diaria) => diaria.id !== arribaId && !(ahora.kind === "cerrado" && diaria.state === "played")));
  const arriba = diarias.find((diaria) => diaria.id === arribaId);
  // Behind the page, the poster on the card; none when it would give the day's film away.
  const fondo = retoPosters[0] ?? (arriba?.id === MAYOR_ID || arriba?.id === "linea" ? arriba.posters[0] : undefined);

  const estados: Record<string, Estado> = {
    [TANDA_ID]: total === 0 || answered === 0 ? { estado: "Nueva", fresco: true } : answered >= total ? { estado: "Terminada" } : { estado: `Van ${answered} de ${total}`, fresco: true },
    [DUELOS_ID]: teToca.length > 0 ? { estado: teToca.length === 1 ? "1 te toca" : `${teToca.length} te tocan`, fresco: true } : { estado: "Sin retos" },
  };
  if (estrenosOpen != null) estados[ESTRENOS_ID] = estrenosOpen > 0 ? { estado: estrenosOpen === 1 ? "Falta 1" : `Faltan ${estrenosOpen}`, fresco: true } : { estado: "Al día" };
  if (bingo) estados[BINGO_ID] = { estado: `${bingo.mine.squares} de 9`, fresco: bingo.mine.squares === 0 };
  if (has(LIGA_ID)) estados[LIGA_ID] = { estado: liga ? `${ordinal(liga.place)}, ${liga.points} pts` : "Sin jugar" };

  const filaOf = ({ juego, pronto }: JuegoEnLista): Fila => ({
    id: juego.id,
    name: juego.name,
    href: pronto ? null : juego.href,
    sub: juego.id === TANDA_ID ? `Época: ${epochLabel(epochsOfDay(tandaDayOf(now)).main)}` : (LINEA_CORTA[juego.id] ?? juego.line),
    ...(pronto ? { estado: juego.launchedOn ? shortDayOf(juego.launchedOn) : "Pronto" } : estados[juego.id]),
  });
  const record = records?.get("imdb")?.best ?? 0;
  const libre: Fila[] = has(MAYOR_ID) ? [{ id: "libre", name: "Racha libre", href: MAYOR_PATH, sub: "Mayor o menor sin fin", estado: record > 0 ? `Récord ${record}` : undefined }] : [];
  const ritmo = listas.ritmo.map(filaOf);
  // The free streak goes right after La tanda.
  const trasTanda = ritmo.findIndex((fila) => fila.id === TANDA_ID) + 1;
  const temporada = listas.seasonal ? temporadaDe(today) : null;
  const boletaAbierta = temporada ? await getSeason(temporada.id, now).then((season) => season.phase === "abierta", () => false) : false;

  return (
    <div className="ex" data-extras="portada">
      <NavLabel label="Extras" />
      <JuegosSeen entry={desde} />
      <div className="ex-ambiente" data-tinte={tinteDe(ahora)} aria-hidden="true">
        {fondo ? <PosterImage name="" posterPath={fondo} ratio="fill" sizes="100vw" tmdbSize="w185" /> : null}
      </div>
      <div>
        <header className="ex-cabeza">
          <BackDisc href="/" label="Volver a Inicio" />
          <div>
            <h1 className="ex-sf">Extras</h1>
            <p>{dateLabelOf(today)}</p>
          </div>
          <div className="ex-cabeza-racha" data-extras="racha">
            <Boletos played={racha.played} total={racha.total} />
            <p className="ex-num">{racha.days > 0 ? diasLabel(racha.days) : "Empieza tu racha"}</p>
          </div>
        </header>
        {ahora.kind === "primera" && ahora.diaria ? <p className="ex-primera">Cada día hay juegos nuevos de cine, los mismos para todos. Empieza con este.</p> : null}
        <Parte nombre="El juego de hoy">
          <TarjetaArriba ahora={ahora} diarias={jugables} racha={racha} day={today} countdown={countdown} retoPosters={retoPosters} now={now} />
        </Parte>
      </div>
      {otras.length > 0 ? (
        <Parte nombre="Las diarias">
          <Diarias diarias={otras} titulo={tituloDiarias(otras.length, arribaId != null)} countdown={countdown} day={today} />
        </Parte>
      ) : null}
      <Parte nombre="Ver juntos">
        <div className="ex-par">
          <VerJuntos posters={cartelera.flatMap((film) => film.posterPath ?? [])} />
          {temporada ? <EnTemporada temporada={temporada} abierta={boletaAbierta} /> : null}
        </div>
      </Parte>
      <Parte nombre="La lista de juegos">
        <div className="ex-listas">
          <ListaJuegos id="juegos-ritmo" titulo="A tu ritmo" filas={[...ritmo.slice(0, trasTanda), ...libre, ...ritmo.slice(trasTanda)]} />
          <ListaJuegos id="juegos-gente" titulo="Con tu gente" filas={listas.gente.map(filaOf)} />
        </div>
      </Parte>
    </div>
  );
}
