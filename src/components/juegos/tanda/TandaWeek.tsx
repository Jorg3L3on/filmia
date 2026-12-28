import { cn } from "@/lib/cn";
import { weekBoxes, weekSummary, type WeekBoxState } from "./week";

const BOX_CLASS: Record<WeekBoxState, string> = {
  played: "border-white bg-white text-[#14181d]",
  missed: "border-line bg-transparent text-fog",
  today: "border-accent bg-transparent text-paper ring-2 ring-accent/40 ring-offset-2 ring-offset-[var(--canvas)]",
  later: "border-dashed border-white/20 bg-white/[0.02] text-fog/60",
};

const STATE_LABEL: Record<WeekBoxState, string> = {
  played: "jugaste",
  missed: "no jugaste",
  today: "hoy",
  later: "falta",
};

/**
 * The week in seven boxes (FIL-I80-2): played, not played, today (played or not) and what is
 * still to come. A count, never a streak: a missed day is an empty box and nothing else.
 */
export const TandaWeek = ({ today, played, tomorrowEpoch }: { today: string; played: readonly string[]; tomorrowEpoch: string }) => {
  const boxes = weekBoxes(today, played);
  return (
    <section className="rounded-2xl border border-line bg-surface p-4" aria-labelledby="tanda-semana" data-tanda="semana">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="tanda-semana" className="text-base font-semibold text-paper">
          Tu semana
        </h2>
        <p className="text-xs text-fog">{weekSummary(boxes)}</p>
      </div>
      <ol className="mt-3 grid grid-cols-7 gap-1.5">
        {boxes.map((box) => {
          const filled = box.played;
          const state: WeekBoxState = box.state === "today" && filled ? "played" : box.state;
          return (
            <li key={box.day} className="flex flex-col items-center gap-1">
              <span
                aria-label={`${box.name}: ${box.state === "today" ? (filled ? "hoy, jugaste" : "hoy") : STATE_LABEL[box.state]}`}
                className={cn(
                  "flex aspect-square w-full max-w-11 items-center justify-center rounded-xl border text-sm font-semibold",
                  BOX_CLASS[state],
                  box.state === "today" && "ring-2 ring-accent/40 ring-offset-2 ring-offset-[var(--canvas)]",
                )}
              >
                {filled ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : null}
              </span>
              <span aria-hidden="true" className={cn("text-[10px] uppercase tracking-wide", box.state === "today" ? "font-semibold text-accent" : "text-fog")}>
                {box.state === "today" ? "Hoy" : box.letter}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 border-t border-line pt-3" data-tanda="manana">
        <p className="whitespace-nowrap font-serif text-lg font-semibold text-paper">Mañana: {tomorrowEpoch}</p>
        <p className="text-sm text-fog">Llegan cinco nuevas, de otra época.</p>
      </div>
    </section>
  );
};
