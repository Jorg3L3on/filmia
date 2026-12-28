import Link from "next/link";
import { AvatarDe, ElencoDe } from "@/components/juegos/monstruitos/Avatar";
import { PaginaExtras } from "@/components/juegos/portada/PaginaExtras";
import { cn } from "@/lib/cn";
import { daysLeftInWeek, LIGA_PATH, LIGA_POINTS, ligaDetail, weekLabel } from "@/lib/juegos/liga/core";
import { loadLiga, parseLigaTab, type LigaTab } from "@/lib/juegos/liga/store";
import { requireUserId } from "@/lib/session";
import { focusRing } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const metadata = { title: "La liga" } as const;

type LigaSearchParams = Record<string, string | string[] | undefined>;

const TABS: { id: LigaTab; label: string }[] = [
  { id: "semana", label: "Esta semana" },
  { id: "pasada", label: "La pasada" },
  { id: "historico", label: "Histórico" },
];

const RULES: { label: string; points: string }[] = [
  { label: "Jugar una diaria", points: `hasta ${LIGA_POINTS.diaria}` },
  { label: "Ganar un duelo", points: String(LIGA_POINTS.dueloGanado) },
  { label: "Empatar un duelo", points: String(LIGA_POINTS.dueloEmpate) },
  { label: "Perder un duelo (por jugarlo)", points: String(LIGA_POINTS.dueloPerdido) },
  { label: "Línea de bingo", points: String(LIGA_POINTS.bingoLinea) },
];

/**
 * La liga de la semana (FIL-I55-3, board Comp-4-liga): the person and who they know in one table, computed on
 * read from what was played. Starts from zero every Monday (Mexico City); no prizes.
 */
export default async function LigaPage({ searchParams }: { searchParams: Promise<LigaSearchParams> }) {
  const userId = await requireUserId();
  const params = await searchParams;
  const tab = parseLigaTab(params.tab);
  const now = new Date();
  const { week, rows } = await loadLiga(userId, tab, now);
  const left = daysLeftInWeek(now);

  return (
    <PaginaExtras
      tinte="liga"
      titulo="La liga"
      rotulo={week ? weekLabel(week) : "Desde noviembre"}
      lado={tab === "semana" ? <span className="ex-estado is-libre">{left === 1 ? "Último día" : `Quedan ${left} días`}</span> : null}
    >
      <ElencoDe nombres={rows.filter((row) => !row.me).map((row) => row.name)} />
      <nav aria-label="Periodo" className="ex-opciones">
        {TABS.map((item) => (
          <Link
            key={item.id}
            href={item.id === "semana" ? LIGA_PATH : `${LIGA_PATH}?tab=${item.id}`}
            replace
            scroll={false}
            aria-current={item.id === tab ? "page" : undefined}
            className={cn("ex-vidrio ex-boton", item.id === tab && "ex-elegida", focusRing)}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {rows.length > 0 ? (
        <ol className="ex-panel ex-gente" aria-label="Tabla">
          {rows.map((row) => (
            <li key={row.userId} className="is-fila" data-liga-row={row.me ? "me" : "other"}>
              <span className="ex-sf ex-num ex-gente-lugar">{row.place}</span>
              <AvatarDe nombre={row.name} yo={row.me} />
              <span className="ex-gente-texto">
                <b>{row.name}</b>
                <span>{ligaDetail(row)}</span>
              </span>
              <span className="ex-sf ex-num ex-gente-puntos is-oro">{row.points}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="ex-panel is-texto">
          {tab === "semana" ? "Nadie ha jugado esta semana. Juega una diaria o reta a alguien y entras a la tabla." : "Nadie jugó en ese periodo."}
        </p>
      )}

      <section aria-labelledby="liga-reglas" className="ex-panel is-texto">
        <h2 id="liga-reglas" className="ex-sf ex-subtitulo mb-2 text-white">
          Cómo se suman puntos
        </h2>
        <dl className="ex-reglas">
          {RULES.map((rule) => (
            <div key={rule.label}>
              <dt>{rule.label}</dt>
              <dd className="ex-num">{rule.points}</dd>
            </div>
          ))}
        </dl>
      </section>
      <p className="ex-nota">El lunes empieza de cero. No hay premios: es para ver quién jugó más. Solo aparece quien jugó, con su primer nombre.</p>
    </PaginaExtras>
  );
}
