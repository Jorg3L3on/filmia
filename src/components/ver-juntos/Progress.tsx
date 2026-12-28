import type { RoomProgress } from "@/lib/ver-juntos/core";

const Bar = ({ label, value, total, who }: { label: string; value: number; total: number; who: string }) => {
  const shown = Math.min(value, total);
  return (
    <div className="flex flex-col gap-1.5" data-avance={who}>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate font-semibold text-paper">{label}</span>
        <span className="shrink-0 tabular-nums text-[#c3cad0]">
          {shown} de {total}
        </span>
      </div>
      <div role="progressbar" aria-label={`Avance: ${label}`} aria-valuemin={0} aria-valuemax={total} aria-valuenow={shown} className="vj-riel">
        <span style={{ width: `${total > 0 ? Math.round((shown / total) * 100) : 0}%` }} />
      </div>
    </div>
  );
};

/** FIL-I83-4 · how far each of the two is: counts only, never the other one's answers. */
export function Progress({ progress, partner }: { progress: RoomProgress; partner: string | null }) {
  return (
    <section aria-label="Avance de los dos" className="vj-panel flex flex-col gap-3 p-4" data-sala-avance>
      <Bar label="Tú" value={progress.mine} total={progress.total} who="mio" />
      <Bar label={partner ?? "La otra persona"} value={progress.theirs} total={progress.total} who="otro" />
      <p className="text-sm text-[#c3cad0]">Solo ves cuántas lleva, nunca qué respondió.</p>
    </section>
  );
}
