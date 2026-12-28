import Link from "next/link";
import { DotsIcon, EyeIcon, FichaIcon, MoonIcon } from "@/components/watchlist/icons";
import type { FichaView } from "@/components/watchlist/types";
import { cn } from "@/lib/cn";
import { glassIconClass, pillActionClass } from "@/lib/ui";
import { CreditsLine } from "@/components/watchlist/CreditsLine";

type WatchlistFichaDetailProps = {
  ficha: FichaView;
  onMarkSeen: () => void;
  onTonight: () => void;
  onMenu: () => void;
  className?: string;
  /** Desktop stage: no clamp. */
  fullSynopsis?: boolean;
  /** Inside a row at phone width: «Ficha» collapses to an icon so the four actions fit. */
  compact?: boolean;
};

/** What unfolds under an open ficha (and fills the desktop stage): synopsis, credits, actions. */
export const WatchlistFichaDetail = ({
  ficha,
  onMarkSeen,
  onTonight,
  onMenu,
  className,
  fullSynopsis = false,
  compact = false,
}: WatchlistFichaDetailProps) => (
  <div className={cn("flex flex-col gap-3", className)}>
    {ficha.overview ? (
      <p
        className={cn(
          "text-pretty text-sm leading-relaxed text-paper/85",
          !fullSynopsis && "line-clamp-4",
        )}
      >
        {ficha.overview}
      </p>
    ) : null}
    {ficha.creditParts ? (
      <CreditsLine parts={ficha.creditParts} className="text-sm leading-relaxed text-fog" />
    ) : null}
    <div className={cn("flex items-center gap-1.5", compact && "ficha-actions-sticky max-[389px]:gap-1")}>
      <button
        type="button"
        onClick={onMarkSeen}
        className={cn(pillActionClass.primary, "flex-1 justify-center whitespace-nowrap px-3", compact && "max-[389px]:px-2.5")}
      >
        <EyeIcon />
        Vi esto
      </button>
      <button
        type="button"
        onClick={onTonight}
        aria-pressed={ficha.pinned}
        className={cn(
          pillActionClass.neutral,
          "justify-center whitespace-nowrap px-3",
          compact && "max-[389px]:px-2.5 max-[359px]:w-11 max-[359px]:shrink-0 max-[359px]:px-0",
          ficha.pinned && "vidrio-elegido",
        )}
      >
        <MoonIcon />
        <span className={cn(compact && "max-[359px]:sr-only")}>{ficha.pinned ? "Para hoy" : "Esta noche"}</span>
      </button>
      {compact ? (
        <Link
          href={`/titulos/${ficha.id}`}
          aria-label={`Ver ficha de ${ficha.name}`}
          title="Ver ficha"
          className={cn(glassIconClass, "size-11")}
        >
          <FichaIcon />
        </Link>
      ) : (
        <Link
          href={`/titulos/${ficha.id}`}
          className={cn(pillActionClass.neutral, "whitespace-nowrap px-4")}
        >
          Ficha
        </Link>
      )}
      <button
        type="button"
        onClick={onMenu}
        aria-label={`Más opciones de ${ficha.name}`}
        className={cn(glassIconClass, "size-11")}
      >
        <DotsIcon />
      </button>
    </div>
  </div>
);
