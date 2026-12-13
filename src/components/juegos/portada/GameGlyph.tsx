import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";

/** Each game its own drawing (no two share one). */
export const GameGlyph = ({ id, posters = [], large = false }: { id: string; posters?: string[]; large?: boolean }) => (
  <span
    className={cn(
      "relative grid shrink-0 place-items-center overflow-hidden border border-white/[0.14] bg-[#12161a] text-accent",
      large ? "h-[7.75rem] w-[6.5rem] rounded-[20px]" : "size-14 rounded-2xl",
    )}
    aria-hidden="true"
    data-glyph={id}
  >
    {id === "tanda" && posters.length > 0 ? (
      posters.slice(0, 3).map((posterPath, index) => (
        <span
          key={posterPath}
          className={cn(
            "absolute top-2.5 h-[39px] w-[26px] overflow-hidden rounded-[4px] shadow-[0_4px_10px_-4px_#000]",
            index === 0 ? "left-[5px] -rotate-12" : index === 1 ? "left-[15px] z-[1]" : "left-[25px] rotate-12",
          )}
        >
          <PosterImage name="" posterPath={posterPath} sizes="26px" tmdbSize="w185" ratio="fill" />
        </span>
      ))
    ) : (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={large ? "size-11" : "size-6"}>
        {id === "tanda" ? (
          <text x="12" y="16.5" textAnchor="middle" fill="currentColor" stroke="none" fontSize="12" fontStyle="italic" style={{ fontFamily: "var(--font-serif)" }}>
            10
          </text>
        ) : id === "mayor" ? (
          <path d="M7 10l5-5 5 5M7 14l5 5 5-5" />
        ) : id === "grupo" ? (
          <>
            <rect x="3" y="4" width="18" height="12" rx="2" />
            <path d="M8 20h8M12 16v4M9.5 11.5 12 9l2.5 2.5" />
          </>
        ) : id === "duelos" ? (
          <>
            <rect x="3.5" y="5" width="7" height="14" rx="1.5" />
            <rect x="13.5" y="5" width="7" height="14" rx="1.5" />
          </>
        ) : id === "detalle" ? (
          <>
            <rect x="4" y="4" width="16" height="16" rx="2.5" strokeDasharray="3 3" />
            <rect x="9" y="9" width="6" height="6" rx="1" />
          </>
        ) : id === "linea" ? (
          <>
            <path d="M3 12h18" />
            <circle cx="7" cy="12" r="2" />
            <circle cx="13" cy="12" r="2" />
            <circle cx="18.5" cy="12" r="2" />
          </>
        ) : id === "reparto" ? (
          <>
            <circle cx="8" cy="9" r="2.5" />
            <circle cx="16" cy="9" r="2.5" />
            <path d="M3.5 18c.6-2.6 2.4-4 4.5-4s3.9 1.4 4.5 4M11.5 18c.6-2.6 2.4-4 4.5-4s3.9 1.4 4.5 4" />
          </>
        ) : id === "cuadricula" ? (
          <path d="M4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16" />
        ) : id === "muro" ? (
          <>
            <rect x="4" y="4" width="7" height="7" rx="1.5" />
            <rect x="13" y="4" width="7" height="7" rx="1.5" />
            <rect x="4" y="13" width="7" height="7" rx="1.5" />
            <rect x="13" y="13" width="7" height="7" rx="1.5" />
          </>
        ) : id === "estrenos" ? (
          <>
            <path d="M4 16h16M6 16v-3M10 16v-5M14 16v-3M18 16v-5" />
            <path d="M12 4v4M10 6l2 2 2-2" />
          </>
        ) : id === "bingo" ? (
          <>
            <rect x="4" y="4" width="16" height="16" rx="2.5" />
            <circle cx="8.5" cy="8.5" r="1" fill="currentColor" />
            <circle cx="15.5" cy="8.5" r="1" fill="currentColor" />
            <circle cx="12" cy="12" r="1" fill="currentColor" />
            <circle cx="8.5" cy="15.5" r="1" fill="currentColor" />
            <circle cx="15.5" cy="15.5" r="1" fill="currentColor" />
          </>
        ) : id === "liga" ? (
          <path d="M4 20v-6h5v6M9 20V9h6v11M15 20v-8h5v8M3 20h18" />
        ) : id === "quiniela" ? (
          <path d="M8 4h8v4a4 4 0 01-8 0zM8 6H5a3 3 0 003 4M16 6h3a3 3 0 01-3 4M12 12v4M9 20h6M10 16h4v4h-4z" />
        ) : (
          <path d="M12 4l2.4 5 5.6.6-4.2 3.8 1.2 5.5L12 16l-5 2.9 1.2-5.5L4 9.6l5.6-.6z" />
        )}
      </svg>
    )}
  </span>
);
