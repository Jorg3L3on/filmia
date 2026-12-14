import { getSagaPartWhere, type SagaPartWhere } from "@/lib/saga/where";

/**
 * Where to watch one part in Mexico (FIL-I77-3): a written chip on its poster,
 * never only a logo. Your platform says TUYA; another included platform, a
 * rent or «No está en México» say so in words. Streamed per part; when the
 * part's availability can't be read it draws nothing.
 */
export default async function SagaWhere({ userId, tmdbId }: { userId: string; tmdbId: number }) {
  const where = await getSagaPartWhere(userId, tmdbId).catch(() => null);
  if (!where) {
    return null;
  }
  return <SagaWhereChip where={where} />;
}

const CHIP_TONE: Record<SagaPartWhere["kind"], string> = {
  mine: "bg-black/75 text-white ring-1 ring-amber-300/70",
  included: "bg-black/70 text-white/90 ring-1 ring-white/15",
  rent: "bg-black/70 text-white/75 ring-1 ring-white/10",
  none: "bg-black/60 text-white/55 ring-1 ring-white/10",
};

export function SagaWhereChip({ where }: { where: SagaPartWhere }) {
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium leading-4 backdrop-blur-sm ${CHIP_TONE[where.kind]}`}
      data-saga-where={where.kind}
    >
      {where.kind === "mine" ? (
        <span className="shrink-0 rounded-full bg-amber-300 px-1 text-[9px] font-bold tracking-wide text-black">
          TUYA
        </span>
      ) : null}
      <span className="truncate">{where.label}</span>
    </span>
  );
}
