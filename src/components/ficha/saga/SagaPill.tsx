import type { Saga } from "@/lib/saga";

/**
 * «Saga <nombre> · parte X de Y» under the ratings (FIL-I77-4): tapping it
 * scrolls to `SAGA_SECTION_ID`. Only drawn when the film has a saga.
 * Skeleton: wired, draws nothing yet.
 */
export default function SagaPill({ saga }: { saga: Saga }) {
  void saga;
  return null;
}
