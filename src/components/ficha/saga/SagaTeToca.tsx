import type { ReactNode } from "react";
import type { Saga } from "@/lib/saga";
import type { SagaNext } from "@/lib/saga/look-core";

/**
 * «Te toca» (FIL-IDEA39, step 3): the part you are missing nearest this one
 * (`sagaNextPart`), «Después de esta» or «Antes de esta», its year and
 * runtime, where to see it in Mexico (the same logo chip as the timeline) and a Quiero ver button that toggles in
 * place; «Completaste la saga» when you watched them all. On desktop it sits
 * left of the timeline: the shelf switches to two columns only when this block
 * renders an element carrying `data-saga-te-toca`. Empty until step 3.
 */
export type SagaTeTocaProps = {
  saga: Saga;
  next: SagaNext;
  where: ReactNode;
};

export default function SagaTeToca(props: SagaTeTocaProps) {
  void props;
  return null;
}
