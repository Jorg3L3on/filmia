import Link from "next/link";
import { NavLabel } from "@/components/NavOriginTracker";
import { Abanico, Avance, Cabeza, Marco } from "@/components/quinielas/Marco";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import { getCeremony, listCeremonies, quinielaToday } from "@/lib/quinielas/ceremonies";
import { ceremonyPath, hubEntries, type HubEntry } from "@/lib/quinielas/hub-core";
import { getClosingTimes, getVoteCounts, getWinnerCounts } from "@/lib/quinielas/store";
import { ballotPosters, dayLabel, daysUntil, formatClose, toBallotCategories } from "@/lib/quinielas/view";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Quinielas de premios" } as const;

const STATE_LABEL: Record<HubEntry["state"], string> = {
  "en-vivo": "En vivo",
  abierta: "Boleta abierta",
  pronto: "Abre pronto",
  proxima: "Próxima",
  resultado: "Ya hay ganadoras",
};

const line = (entry: HubEntry) => {
  switch (entry.state) {
    case "abierta":
      return `Vota hasta el ${entry.closesAt ? formatClose(entry.closesAt) : dayLabel(entry.ceremonyOn)}`;
    case "en-vivo":
      return entry.announced > 0 ? `${entry.announced} de ${entry.total} categorías anunciadas.` : "Ya empezó la ceremonia.";
    case "resultado":
      return "Mira a cuántas les atinaste.";
    case "pronto":
      return `Ya hay nominadas. La ceremonia es el ${dayLabel(entry.ceremonyOn)}.`;
    default:
      return `Las nominadas salen el ${dayLabel(entry.nominationsOn)}.`;
  }
};

const action = (entry: HubEntry) => {
  switch (entry.state) {
    case "abierta":
      return entry.voted === 0 ? "Votar" : entry.voted < entry.total ? "Seguir votando" : "Ver mis votos";
    case "en-vivo":
      return "Ver mis aciertos";
    case "resultado":
      return "Ver mi resultado";
    case "pronto":
      return "Ver las nominadas";
    default:
      return "Ver más";
  }
};

const Entrega = ({ entry, today }: { entry: HubEntry; today: string }) => {
  const { info, state } = entry;
  const path = ceremonyPath(info.id);
  const days = daysUntil(today, state === "proxima" ? entry.nominationsOn : entry.ceremonyOn);
  const file = state === "proxima" ? null : getCeremony(info.id);
  const headingId = `entrega-${info.id}`;
  const done = state === "abierta" && entry.voted >= entry.total;
  return (
    <li className="ex-tarjeta" data-entrega={info.id} data-state={state}>
      <Abanico posters={file ? ballotPosters(toBallotCategories(file)) : []} />
      <div className="qn-cuerpo">
        <div className="qn-entrega">
          <div>
            <p className="is-rotulo">{STATE_LABEL[state]}</p>
            <h2 id={headingId} className="ex-sf">
              {info.awardName} {info.year}
            </h2>
            <p>{line(entry)}</p>
          </div>
          {days > 0 ? (
            <div className="qn-dias">
              <span className="ex-grandota is-oro">{days}</span>
              <p>{days === 1 ? "día" : "días"}</p>
            </div>
          ) : null}
        </div>
        {state === "abierta" ? (
          <p className="qn-lleva ex-num">
            <Avance value={entry.voted} total={entry.total} />
            <span>
              <b>{entry.voted}</b> de {entry.total}
            </span>
          </p>
        ) : null}
        <div className="qn-botones">
          <Link href={done ? `${path}/boleta` : path} aria-describedby={headingId} className="ex-cristal ex-boton ex-toca">
            {action(entry)}
          </Link>
          <Link href={`${path}/grupos`} aria-describedby={headingId} className="ex-vidrio ex-boton ex-toca">
            Grupos
          </Link>
        </div>
      </div>
    </li>
  );
};

/**
 * Quinielas de premios (FIL-I51-8, FIL-137): every ceremony in season or still ahead, the live and open
 * ones first, each with its nominees' posters. Two can be open at once (BAFTA and the Óscar in February).
 */
export default async function QuinielasHubPage() {
  const userId = await requireUserId();
  const now = new Date();
  const today = quinielaToday(now);
  const [closingTimes, voteCounts, winnerCounts] = await Promise.all([getClosingTimes(), getVoteCounts(userId), getWinnerCounts()]);
  const entries = hubEntries(listCeremonies(), { today, now, closingTimes, voteCounts, winnerCounts });
  const first = entries.find((entry) => entry.state !== "proxima");
  const file = first ? getCeremony(first.info.id) : null;

  return (
    <Marco fondo={file ? ballotPosters(toBallotCategories(file), 1)[0] : null}>
      <NavLabel label="Quinielas de premios" />
      <Cabeza href={JUEGOS_PATH} volver="Volver a Extras" titulo="Quinielas de premios" />
      <p className="qn-dice" data-quiniela-hub>
        Di quién gana cada categoría, reta a tus amigos y sigue tus aciertos la noche de la ceremonia.
      </p>
      {entries.length === 0 ? (
        <section className="ex-tarjeta" data-quiniela-hub-empty>
          <div className="qn-cuerpo">
            <h2 className="ex-sf">Abre con las nominaciones</h2>
            <p className="qn-dice">Globos de Oro en diciembre, BAFTA y Óscar en enero, Emmy en julio. Cada quiniela aparece aquí ese día.</p>
          </div>
        </section>
      ) : (
        <ul className="flex flex-col gap-4">
          {entries.map((entry) => (
            <Entrega key={entry.info.id} entry={entry} today={today} />
          ))}
        </ul>
      )}
    </Marco>
  );
}
