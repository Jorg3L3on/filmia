import { SAGA_SECTION_ID, type Saga } from "@/lib/saga";
import { sagaCleanName, sagaSpanLine } from "@/lib/saga/look-core";
import type { SagaProgress } from "@/lib/saga/progress-core";
import { eyebrowClass } from "@/lib/ui";

/**
 * La saga's header (FIL-IDEA39, step 2): the clean name (`sagaCleanName`),
 * «N películas · año–año» (`sagaSpanLine`) and a ring with how many parts you
 * watched. It carries the section's heading, so the shelf's
 * `aria-labelledby` points here.
 */
export type SagaHeaderProps = {
  saga: Saga;
  progress: SagaProgress;
};

export default function SagaHeader({ saga, progress }: SagaHeaderProps) {
  const name = sagaCleanName(saga);
  const total = saga.parts.length;
  const watched = Math.min(progress.watchedCount, total);
  return (
    <header className="flex items-center gap-4" data-saga-header>
      <div className="min-w-0 flex-1 space-y-1">
        <h2 id={`${SAGA_SECTION_ID}-title`} className={eyebrowClass}>
          La saga
        </h2>
        <p className="font-serif text-xl leading-tight text-paper text-balance sm:text-2xl" data-saga-name>
          {name}
        </p>
        <p className="text-sm text-fog" data-saga-span>
          {sagaSpanLine(saga)}
        </p>
      </div>
      <SagaRing watched={watched} total={total} />
    </header>
  );
}

const RADIUS = 20;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** The watched ring: green arc for the parts you saw, «N/Y» in the middle. */
const SagaRing = ({ watched, total }: { watched: number; total: number }) => {
  const fraction = total > 0 ? watched / total : 0;
  const label =
    watched === 0
      ? `Aún no ves ninguna de las ${total}`
      : watched === total
        ? `Viste las ${total}`
        : `Viste ${watched} de ${total}`;
  return (
    <div
      role="img"
      aria-label={label}
      title={label}
      className="relative grid size-14 shrink-0 place-items-center"
      data-saga-ring
      data-watched={watched}
    >
      <svg viewBox="0 0 48 48" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
        <circle cx="24" cy="24" r={RADIUS} fill="none" strokeWidth="4" className="stroke-line" />
        {watched > 0 ? (
          <circle
            cx="24"
            cy="24"
            r={RADIUS}
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
            className="stroke-success transition-[stroke-dashoffset] duration-500 motion-reduce:transition-none"
          />
        ) : null}
      </svg>
      <span aria-hidden="true" className="relative text-sm font-semibold tabular-nums text-paper">
        {watched}
        <span className="text-fog">/{total}</span>
      </span>
    </div>
  );
};
