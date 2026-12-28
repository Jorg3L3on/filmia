import { adminCard } from "@/components/admin/AdminFrame";
import type { ArrivalsReport } from "@/lib/recien-llego/admin-arrivals";
import type { CrawlReport } from "@/lib/recien-llego/admin-report";

/** FIL-IDEA42 · the «Recién llegó» card of /admin. Same look as AdminPanel's cards. Counts only. */
const numberFormat = new Intl.NumberFormat("en-US");
const TONO: Record<CrawlReport["tone"], string | undefined> = { ok: "bien", warn: undefined, danger: "mal" };

const titles = (value: number) => `${numberFormat.format(value)} ${value === 1 ? "título" : "títulos"}`;

function CountRows({ rows, label }: { rows: Array<{ key: string; label: string; count: number }>; label: string }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <ul aria-label={label} className="flex flex-col gap-1.5">
      {rows.map((row) => (
        <li key={row.key} className="grid grid-cols-[minmax(0,7.5rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-paper">{row.label}</span>
          <span className="adm-barra">
            <span style={{ width: `${(row.count / max) * 100}%` }} />
          </span>
          <span className="tabular-nums text-fog">{numberFormat.format(row.count)}</span>
        </li>
      ))}
    </ul>
  );
}

const CRAWL_NOTE: Record<CrawlReport["state"], string> = {
  complete: "Recorrió todas las plataformas y marcó lo nuevo frente al último día completo.",
  baseline: "Primer día completo: guardó lo que hay en cada plataforma, sin marcar llegadas.",
  partial: "Se detuvo antes de terminar: hoy no marca llegadas del recorrido.",
  running: "Empezó y todavía no termina.",
  failed: "Se detuvo por un error: hoy no marca llegadas del recorrido.",
  none: "Hoy no hay registro del recorrido.",
};

function CrawlCard({ crawl, day }: { crawl: CrawlReport | null; day: string }) {
  return (
    <div className={adminCard}>
      <span className="font-semibold text-paper">Recorrido de hoy</span>
      {crawl == null ? (
        <p className="adm-nota">No se pudo leer el recorrido.</p>
      ) : (
        <>
          <p className="adm-numero" data-tono={TONO[crawl.tone]}>{crawl.label}</p>
          <p className="adm-nota">{CRAWL_NOTE[crawl.state]}</p>
          {crawl.state === "none" ? null : (
            <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm">
              <dt className="text-fog">Agregó al catálogo</dt>
              <dd className="text-right tabular-nums text-paper">{titles(crawl.catalogAdded)}</dd>
              <dt className="text-fog">Llegadas marcadas</dt>
              <dd className="text-right tabular-nums text-paper">{titles(crawl.arrivals)}</dd>
              <dt className="text-fog">Títulos vistos</dt>
              <dd className="text-right tabular-nums text-paper">{numberFormat.format(crawl.titlesSeen)}</dd>
            </dl>
          )}
          {crawl.error ? <p className="vidrio-aviso break-words">{crawl.error}</p> : null}
          <p className="adm-nota">Día {day}, hora de Ciudad de México.</p>
        </>
      )}
    </div>
  );
}

/** FIL-I84-5 · arrivals of 14 days by platform and origin, and how today's platform crawl went. */
export function ArrivalsSection({ report }: { report: ArrivalsReport }) {
  const { arrivals, crawl, day } = report;
  return (
    <section aria-labelledby="admin-llegadas" className="adm-parte">
      <h2 id="admin-llegadas">
        Recién llegó
      </h2>
      <div className="grid gap-3 md:grid-cols-3">
        <div className={adminCard}>
          <span className="font-semibold text-paper">Llegadas de 14 días</span>
          {arrivals == null ? (
            <p className="adm-nota">No se pudo leer el catálogo.</p>
          ) : (
            <>
              <p className="adm-numero">
                {numberFormat.format(arrivals.total)}{" "}
                <span>{arrivals.total === 1 ? "título" : "títulos"}</span>
              </p>
              <p className="adm-nota">
                {titles(arrivals.week)} en los últimos 7 días. Por origen:
              </p>
              <CountRows
                label="Llegadas por origen"
                rows={arrivals.byOrigin.map((row) => ({ key: row.origin ?? "sin-origen", label: row.label, count: row.count }))}
              />
            </>
          )}
        </div>
        <div className={adminCard}>
          <span className="font-semibold text-paper">Por plataforma</span>
          {arrivals == null ? (
            <p className="adm-nota">No se pudo leer el catálogo.</p>
          ) : arrivals.byPlatform.length === 0 ? (
            <p className="adm-nota">Ninguna llegada en 14 días.</p>
          ) : (
            <>
              <CountRows
                label="Llegadas por plataforma"
                rows={arrivals.byPlatform.map((row) => ({ key: row.platform, label: row.label, count: row.count }))}
              />
              <p className="adm-nota">
                Un título en dos plataformas cuenta en las dos.
                {arrivals.withoutPlatform > 0 ? ` ${titles(arrivals.withoutPlatform)} sin plataforma conocida.` : ""}
              </p>
            </>
          )}
        </div>
        <CrawlCard crawl={crawl} day={day} />
      </div>
    </section>
  );
}
