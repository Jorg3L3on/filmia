import { formatShortDay } from "@/lib/cine-core";
import { HitArea } from "@/components/HitArea";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** Chain carteleras (no film deep links: neither chain has a public API). Cinemex opens its app via Universal Links. */
export const CHAINS = [
  { name: "Cinépolis", now: "https://cinepolis.com/cartelera", upcoming: "https://cinepolis.com/proximos-estrenos" },
  { name: "Cinemex", now: "https://cinemex.com/cartelera", upcoming: "https://cinemex.com/proximamente" },
] as const;

/**
 * Ficha badge (FIL-I17-4): «● En cines» while it shows, «Llega el 6 nov» before; never both, and
 * none once it streams in MX (the caller decides that). Under it, the chains' carteleras.
 */
export const CinemaBadge = ({ release }: { release: { status: "now" | "upcoming"; mxReleaseDate: string } }) => {
  const showing = release.status === "now";
  return (
    <div className="space-y-2">
      {showing ? (
        <span className="vidrio inline-flex h-8 items-center gap-2 px-3 text-sm font-semibold">
          <span className="size-1.5 rounded-full bg-white" aria-hidden="true" />
          En cines
        </span>
      ) : (
        <span className="vidrio inline-flex h-8 items-center gap-2 px-3 text-sm font-semibold">
          Llega el {formatShortDay(release.mxReleaseDate)}
        </span>
      )}
      <p className="text-sm text-[#c4cad1]">
        Ver horarios en{" "}
        {CHAINS.map((chain, index) => (
          <span key={chain.name}>
            {index > 0 ? " · " : null}
            <a
              href={showing ? chain.now : chain.upcoming}
              target="_blank"
              rel="noopener"
              className={cn("relative font-medium text-[#e6e9ec] underline-offset-2 hover:text-paper hover:underline", focusRing)}
            >
              {chain.name}
              <span aria-hidden="true"> ↗</span>
              <HitArea />
            </a>
          </span>
        ))}
      </p>
    </div>
  );
};
