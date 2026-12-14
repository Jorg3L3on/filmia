import type { ReactNode } from "react";
import type { Saga } from "@/lib/saga";
import type { SagaProgress } from "@/lib/saga/progress";

/**
 * «La saga» (FIL-I77-2): the saga's name, «Estás en la parte X de Y · Viste N»,
 * the progress bar and the posters in release order, anchored at
 * `SAGA_SECTION_ID`. `where` holds each part's streamed chip by TMDB id.
 * Skeleton: wired, draws nothing yet.
 */
export type SagaShelfProps = {
  saga: Saga;
  progress: SagaProgress;
  where: Record<number, ReactNode>;
};

export default function SagaShelf({ saga, progress, where }: SagaShelfProps) {
  void saga;
  void progress;
  void where;
  return null;
}
