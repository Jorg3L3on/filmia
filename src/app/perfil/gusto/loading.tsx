import { ShimmerBlock } from "@/components/PageSkeletons";

/** «Tu gusto» while it loads: the header and three groups at their final heights. */
export default function Loading() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 pb-10" aria-busy="true" aria-label="Cargando tu gusto">
      <ShimmerBlock className="h-24 w-full rounded-2xl" />
      {[0, 1, 2].map((index) => (
        <div key={index} className="space-y-3">
          <ShimmerBlock className="h-7 w-40 rounded-lg" />
          <ShimmerBlock className="h-56 w-full rounded-2xl" />
        </div>
      ))}
    </div>
  );
}
