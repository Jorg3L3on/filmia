import type { ReactNode } from "react";
import { SAGA_SECTION_ID, type Saga } from "@/lib/saga";
import { sagaNextPart } from "@/lib/saga/look-core";
import type { SagaProgress } from "@/lib/saga/progress-core";
import SagaHeader from "./SagaHeader";
import SagaTeToca from "./SagaTeToca";
import SagaTimeline from "./SagaTimeline";

/**
 * «La saga» (FIL-I77-2, redrawn in FIL-IDEA39), anchored at `SAGA_SECTION_ID`:
 * `SagaHeader` (clean name, years and the watched ring), `SagaTeToca` (the part
 * you are missing nearest this one) and `SagaTimeline` (the parts in release
 * order on a line of knots, each with its platform's logo). `where` holds each
 * part's streamed chip by TMDB id. On desktop the body turns into two columns
 * («Te toca» left, the timeline right) only when «Te toca» renders, so an empty slot changes nothing.
 */
export type SagaShelfProps = {
  saga: Saga;
  progress: SagaProgress;
  where: Record<number, ReactNode>;
};

export default function SagaShelf({ saga, progress, where }: SagaShelfProps) {
  const next = sagaNextPart(saga, progress);
  const nextWhere = next.kind === "next" ? where[next.part.tmdbId] : null;
  return (
    <section id={SAGA_SECTION_ID} aria-labelledby={`${SAGA_SECTION_ID}-title`} className="ficha-panel scroll-mt-24 space-y-3" data-saga-shelf>
      <SagaHeader saga={saga} progress={progress} />

      <div
        data-saga-body
        className="space-y-4 lg:items-start lg:gap-6 lg:space-y-0 lg:has-[[data-saga-te-toca]]:grid lg:has-[[data-saga-te-toca]]:grid-cols-[18rem_minmax(0,1fr)]"
      >
        <SagaTeToca saga={saga} next={next} where={nextWhere} />
        <div className="min-w-0 space-y-3">
          <SagaTimeline saga={saga} progress={progress} where={where} />
        </div>
      </div>
    </section>
  );
}
