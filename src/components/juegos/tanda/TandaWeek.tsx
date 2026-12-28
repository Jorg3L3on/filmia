import { cn } from "@/lib/cn";
import { weekBoxes, weekSummary, type WeekBoxState } from "./week";

const BOX_CLASS: Record<WeekBoxState, string> = {
  played: "border-white bg-white text-[#14181d]",
  missed: "border-white/20 bg-transparent",
  today: "border-white bg-white/15",
  later: "border-dashed border-white/20 bg-transparent",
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
    <section className="ex-panel is-texto" aria-labelledby="tanda-semana" data-tanda="semana">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="tanda-semana" className="ex-sf ex-subtitulo text-white">
          Tu semana
        </h2>
        <p className="ex-nota">{weekSummary(boxes)}</p>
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
                  box.state === "today" && "shadow-[0_0_0_3px_rgb(255_255_255/.3)]",
                )}
              >
                {filled ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : null}
              </span>
              <span aria-hidden="true" className={cn("text-sm", box.state === "today" ? "font-semibold text-white" : "")}>
                {box.state === "today" ? "Hoy" : box.letter}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 border-t border-white/15 pt-3" data-tanda="manana">
        <p className="ex-sf text-lg text-white">Mañana: {tomorrowEpoch}</p>
        <p className="ex-nota">Llegan cinco nuevas, de otra época.</p>
      </div>
    </section>
  );
};
