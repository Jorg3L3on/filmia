import { cn } from "@/lib/cn";
import { sagaLogoChip } from "@/lib/saga/look-core";
import { getSagaPartWhere, type SagaPartWhere } from "@/lib/saga/where";

/**
 * Where to watch one part in Mexico (FIL-I77-3, logos since FIL-IDEA39): the
 * platform's logo, with «TUYA» or «Renta» kept in a word; «No está en México»
 * stays written. Streamed per part; when the part's availability can't be
 * read it draws nothing.
 */
export default async function SagaWhere({ userId, tmdbId }: { userId: string; tmdbId: number }) {
  const where = await getSagaPartWhere(userId, tmdbId).catch(() => null);
  if (!where) {
    return null;
  }
  return <SagaWhereChip where={where} />;
}

/** The not-in-Mexico chip stays written, dotted as before (FIL-IDEA39). */
const NoneChip = ({ label }: { label: string }) => (
  <span
    className="inline-flex max-w-full items-center rounded-full border border-dashed border-white/20 px-2 py-0.5 text-[11px] font-medium leading-4 text-white/55"
    data-saga-where="none"
  >
    <span className="truncate">{label}</span>
  </span>
);

/** The platform's logo, 26 px with app corners; a square with its initial when TMDB has none. */
const PlatformLogo = ({ logoUrl, platform, initial }: { logoUrl: string | null; platform: string; initial: string }) =>
  logoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- TMDB's tiny logo, already sized; no optimizer round trip.
    <img
      src={logoUrl}
      alt={platform}
      title={platform}
      width={26}
      height={26}
      loading="lazy"
      decoding="async"
      className="size-[26px] shrink-0 rounded-[7px] object-cover ring-1 ring-white/10"
      data-saga-logo
    />
  ) : (
    <span
      role="img"
      aria-label={platform}
      title={platform}
      className="grid size-[26px] shrink-0 place-items-center rounded-[7px] bg-chrome text-xs font-bold text-paper ring-1 ring-white/10"
      data-saga-logo-initial
    >
      {initial}
    </span>
  );

/**
 * Where to see a part as its platform's logo (FIL-IDEA39, decision 4): «TUYA»
 * keeps the amber edge and the word, a rent or buy keeps «Renta» or «Compra»,
 * another included platform is the logo alone. The name is the logo's
 * accessible text and its title.
 */
export function SagaWhereChip({ where }: { where: SagaPartWhere }) {
  const chip = sagaLogoChip(where);
  if (!chip) {
    return <NoneChip label={where.label} />;
  }
  const logo = <PlatformLogo logoUrl={where.logoUrl} platform={chip.platform} initial={chip.initial} />;
  if (!chip.word) {
    return (
      <span className="inline-flex" data-saga-where={where.kind}>
        {logo}
      </span>
    );
  }
  const mine = where.kind === "mine";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[10px] py-[3px] pl-[3px] pr-2 text-[11px] font-bold leading-4 tracking-wide",
        mine ? "bg-amber-300/10 text-amber-200 ring-1 ring-amber-300/70" : "bg-white/[0.06] text-white/75 ring-1 ring-white/12",
      )}
      data-saga-where={where.kind}
    >
      {logo}
      <span>{chip.word}</span>
    </span>
  );
}
