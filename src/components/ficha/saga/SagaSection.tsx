import { Suspense, type ReactNode } from "react";
import type { Saga } from "@/lib/saga";
import { EMPTY_SAGA_PROGRESS, getSagaProgress } from "@/lib/saga/progress";
import SagaPill from "./SagaPill";
import SagaShelf from "./SagaShelf";
import SagaWhere from "./SagaWhere";

/**
 * La saga en la ficha (FIL-I77). Two streamed slots fed by one cached read
 * (`getFichaSaga`): the pill under the ratings and the section between
 * «Disponible en MX» (and your review) and «Si te gustó». Each sits behind its
 * own Suspense with no placeholder, so a ficha without a saga, or whose read
 * failed, looks as it does today and never waits for it.
 */

type SagaSlotProps = {
  sagaPromise: Promise<Saga | null>;
  userIdPromise: Promise<string>;
};

export const SagaSection = (props: SagaSlotProps) => (
  <Suspense fallback={null}>
    <SagaSectionBlock {...props} />
  </Suspense>
);

const SagaSectionBlock = async ({ sagaPromise, userIdPromise }: SagaSlotProps) => {
  const saga = await sagaPromise;
  if (!saga) {
    return null;
  }
  const userId = await userIdPromise;
  const progress = await getSagaProgress(userId, saga).catch(() => EMPTY_SAGA_PROGRESS);
  // One streamed chip per part (FIL-I77-3): a slow one never holds the row.
  const where: Record<number, ReactNode> = Object.fromEntries(
    saga.parts.map((part) => [
      part.tmdbId,
      <Suspense key={part.tmdbId} fallback={null}>
        <SagaWhere userId={userId} tmdbId={part.tmdbId} releaseDate={part.releaseDate} />
      </Suspense>,
    ]),
  );
  return <SagaShelf saga={saga} progress={progress} where={where} />;
};

export const SagaPillSlot = ({ sagaPromise }: { sagaPromise: Promise<Saga | null> }) => (
  <Suspense fallback={null}>
    <SagaPillBlock sagaPromise={sagaPromise} />
  </Suspense>
);

const SagaPillBlock = async ({ sagaPromise }: { sagaPromise: Promise<Saga | null> }) => {
  const saga = await sagaPromise;
  return saga ? <SagaPill saga={saga} /> : null;
};
