import type { RoomProgress } from "@/lib/ver-juntos/core";

const Bar = ({ label, value, total, who }: { label: string; value: number; total: number; who: string }) => {
  const percent = total > 0 ? Math.round((Math.min(value, total) / total) * 100) : 0;
  return (
    <div className="flex flex-col gap-1" data-avance={who}>
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums opacity-70">
          {Math.min(value, total)} de {total}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`Avance: ${label}`}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={Math.min(value, total)}
        className="h-2 w-full overflow-hidden rounded-full bg-current/15"
      >
        <div className="h-full rounded-full bg-current transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
};

/**
 * FIL-I83-4 · how far each person is while swiping: counts only, never the other one's answers.
 * `mine` may come from the deck on the client so it moves with each vote.
 */
export function Progress({ progress }: { progress: RoomProgress }) {
  return (
    <section aria-label="Avance de los dos" className="flex flex-col gap-2 rounded-2xl border p-3" data-sala-avance>
      <Bar label="Tú" value={progress.mine} total={progress.total} who="mio" />
      {progress.joined ? (
        <Bar label="La otra persona" value={progress.theirs} total={progress.total} who="otro" />
      ) : (
        <p className="text-xs opacity-70">La otra persona aún no entra. Su avance aparece aquí cuando abra tu enlace.</p>
      )}
      <p className="text-[11px] opacity-60">Solo ves cuántas lleva, nunca qué respondió.</p>
    </section>
  );
}
