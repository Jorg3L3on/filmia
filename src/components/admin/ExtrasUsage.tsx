import { cn } from "@/lib/cn";
import type { ExtrasUsageRow } from "@/lib/juegos/metrics";

const numberFormat = new Intl.NumberFormat("en-US");
const weekFormat = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "UTC" });

const weekLabel = (week: string) => weekFormat.format(new Date(`${week}T12:00:00Z`)).replace(".", "");

const th = "border-b border-line py-2 font-medium";
const td = "border-b border-surface py-2.5";

/**
 * FIL-82 · Uso de Extras: one row per game of the cartel, one column per Mexico City week
 * (Monday to Sunday), each cell partidas · personas. Counts only: never a name, email or id.
 */
export function ExtrasUsage({ usage }: { usage: { weeks: string[]; current: string; rows: ExtrasUsageRow[] } | null }) {
  return (
    <section id="uso-extras" aria-labelledby="admin-extras" className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between">
        <h2 id="admin-extras" className="text-[13px] font-semibold uppercase tracking-[0.06em] text-fog">
          Uso de Extras
        </h2>
        <span className="text-xs text-faint md:hidden" aria-hidden="true">
          desliza →
        </span>
      </div>
      {usage == null ? (
        <p className="rounded-2xl border border-line bg-well p-4 text-[13px] text-fog">No se pudieron leer las partidas.</p>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <table className="w-full border-collapse whitespace-nowrap text-sm tabular-nums">
            <thead>
              <tr className="text-fog">
                <th scope="col" className={cn(th, "sticky left-0 z-10 bg-canvas pr-4 text-left")}>
                  Juego
                </th>
                {usage.weeks.map((week) => (
                  <th
                    key={week}
                    scope="col"
                    className={cn(th, "px-3 text-right", week === usage.current && "text-star")}
                  >
                    <span className="block">{weekLabel(week)}</span>
                    {week === usage.current ? <span className="block text-[11px] font-normal">en curso</span> : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {usage.rows.map((row) => (
                <tr key={row.id} className="text-paper">
                  <th
                    scope="row"
                    className={cn(td, "sticky left-0 z-10 max-w-[150px] truncate bg-canvas pr-4 text-left font-normal md:max-w-none")}
                  >
                    {row.name}
                  </th>
                  {row.cells == null ? (
                    <td colSpan={usage.weeks.length} className={cn(td, "px-3 text-left text-faint")}>
                      sin dato
                    </td>
                  ) : (
                    row.cells.map((cell, index) => (
                      <td
                        key={usage.weeks[index]}
                        className={cn(td, "px-3 text-right", cell.partidas === 0 && "text-faint")}
                      >
                        {numberFormat.format(cell.partidas)}
                        <span className="text-fog"> · {numberFormat.format(cell.personas)}</span>
                      </td>
                    ))
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-faint">
        Cada celda: partidas · personas. Semanas de lunes a domingo, hora de Ciudad de México. Una partida libre cuenta
        con al menos una respuesta y una diaria al terminarla; La tanda cuenta una por persona y semana; Duelos, los
        retos enviados; quinielas, las boletas con al menos un voto. «Sin dato»: el juego no guarda partidas propias.
      </p>
    </section>
  );
}
