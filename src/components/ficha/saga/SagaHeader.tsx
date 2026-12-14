import type { Saga } from "@/lib/saga";
import type { SagaProgress } from "@/lib/saga/progress-core";

/**
 * La saga's header (FIL-IDEA39, step 2): the clean name (`sagaCleanName`),
 * «N películas · año–año» (`sagaSpanLine`) and a ring with how many parts you
 * watched. Empty until step 2: the shelf still draws today's header.
 */
export type SagaHeaderProps = {
  saga: Saga;
  progress: SagaProgress;
};

export default function SagaHeader(props: SagaHeaderProps) {
  void props;
  return null;
}
