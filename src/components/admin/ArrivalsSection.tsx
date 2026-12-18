import { cn } from "@/lib/cn";
import type { ArrivalsReport } from "@/lib/recien-llego/admin-arrivals";
import type { CrawlReport } from "@/lib/recien-llego/admin-report";

/** FIL-IDEA42 · the «Recién llegó» card of /admin. Same look as AdminPanel's cards. Counts only. */
const numberFormat = new Intl.NumberFormat("en-US");
const sectionTitle = "text-[13px] font-semibold uppercase tracking-[0.06em] text-fog";
const card = "flex flex-col gap-2.5 rounded-2xl border border-line bg-well p-4";
const TONE_TEXT: Record<CrawlReport["tone"], string> = { ok: "text-success", warn: "text-star", danger: "text-danger" };

const titles = (value: number) => `${numberFormat.format(value)} ${value === 1 ? "título" : "títulos"}`;

function CountRows({ rows, label }: { rows: Array<{ key: string; label: string; count: number }>; label: string }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <ul aria-label={label} className="flex flex-col gap-1.5">
      {rows.map((row) => (
        <li key={row.key} className="grid grid-cols-[minmax(0,7.5rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-paper">{row.label}</span>
          <span className="h-1.5 overflow-hidden rounded-full bg-line">
            <span className="block h-full rounded-full bg-star" style={{ width: `${(row.count / max) * 100}%` }} />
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
    <div className={card}>
      <span className="font-semibold text-paper">Recorrido de hoy</span>
      {crawl == null ? (
        <p className="text-[13px] text-fog">No se pudo leer el recorrido.</p>
      ) : (
        <>
          <p className={cn("text-[1.75rem] font-semibold leading-tight", TONE_TEXT[crawl.tone])}>{crawl.label}</p>
          <p className="text-[13px] text-fog">{CRAWL_NOTE[crawl.state]}</p>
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
          {crawl.error ? <p className="break-words text-[13px] text-danger">{crawl.error}</p> : null}
          <p className="text-xs text-fog">Día {day}, hora de Ciudad de México.</p>
        </>
      )}
    </div>
  );
}

/** FIL-I84-5 · arrivals of 14 days by platform and origin, and how today's platform crawl went. */
export function ArrivalsSection({ report }: { report: ArrivalsReport }) {
  const { arrivals, crawl, day } = report;
  return (
    <section aria-labelledby="admin-llegadas" className="flex flex-col gap-3">
      <h2 id="admin-llegadas" className={sectionTitle}>
        Recién llegó
      </h2>
      <div className="grid gap-3 md:grid-cols-3">
        <div className={card}>
          <span className="font-semibold text-paper">Llegadas de 14 días</span>
          {arrivals == null ? (
            <p className="text-[13px] text-fog">No se pudo leer el catálogo.</p>
          ) : (
            <>
              <p className="text-[1.75rem] font-semibold tabular-nums text-paper">
                {numberFormat.format(arrivals.total)}{" "}
                <span className="text-base font-normal text-fog">{arrivals.total === 1 ? "título" : "títulos"}</span>
              </p>
              <p className="text-[13px] text-fog">
                {titles(arrivals.week)} en los últimos 7 días. Por origen:
              </p>
              <CountRows
                label="Llegadas por origen"
                rows={arrivals.byOrigin.map((row) => ({ key: row.origin ?? "sin-origen", label: row.label, count: row.count }))}
              />
            </>
          )}
        </div>
        <div className={card}>
          <span className="font-semibold text-paper">Por plataforma</span>
          {arrivals == null ? (
            <p className="text-[13px] text-fog">No se pudo leer el catálogo.</p>
          ) : arrivals.byPlatform.length === 0 ? (
            <p className="text-[13px] text-fog">Ninguna llegada en 14 días.</p>
          ) : (
            <>
              <CountRows
                label="Llegadas por plataforma"
                rows={arrivals.byPlatform.map((row) => ({ key: row.platform, label: row.label, count: row.count }))}
              />
              <p className="text-[13px] text-fog">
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
