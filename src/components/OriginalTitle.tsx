import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { originalTitleToShow } from "@/lib/title-names";

type OriginalTitleProps = {
  name: string;
  originalName: string | null | undefined;
  className?: string;
  style?: CSSProperties;
  /** A muted «Título original» before it (the ficha). */
  labeled?: boolean;
  /** The ficha has room: a long title goes to a second line instead of being cut (FIL-145). */
  wrap?: boolean;
};

/**
 * The original title under the Mexican one (FIL-I48-3), on one truncated line unless `wrap`.
 * Draws nothing when there is no original or it reads the same as `name`.
 */
export const OriginalTitle = ({ name, originalName, className, style, labeled = false, wrap = false }: OriginalTitleProps) => {
  const original = originalTitleToShow(name, originalName);
  if (!original) {
    return null;
  }
  return (
    <span className={cn("block max-w-full", wrap ? "text-balance [overflow-wrap:anywhere]" : "truncate", className)} style={style} data-original-title>
      {labeled ? <span className="mr-1.5 text-mist">Título original</span> : <span className="sr-only">Título original: </span>}
      <span className="italic">{original}</span>
    </span>
  );
};
