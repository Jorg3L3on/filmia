import type { ReactNode } from "react";
import type { Saga } from "@/lib/saga";
import type { SagaProgress } from "@/lib/saga/progress-core";

/**
 * The parts on a timeline (FIL-IDEA39, step 4): one knot per year (green
 * watched, orange ring yours, hollow pending), 150 px posters (180 px on
 * desktop), whole titles on two lines, where to see it as the platform's
 * logo with «TUYA», «Renta» or «Compra» in a word (`sagaLogoChip`; a square
 * with the initial when TMDB has no logo), starting on your part, decade jumps past eight
 * parts, and the same poster flight. Replaces the segment bar and the rail.
 * Empty until step 4: the shelf still draws today's bar and rail.
 */
export type SagaTimelineProps = {
  saga: Saga;
  progress: SagaProgress;
  where: Record<number, ReactNode>;
};

export default function SagaTimeline(props: SagaTimelineProps) {
  void props;
  return null;
}
