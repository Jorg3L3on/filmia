import type { ReactNode } from "react";
import { ShareButton, ShareIcon } from "@/components/share/ShareButton";
import { cn } from "@/lib/cn";
import { sharePath } from "@/lib/share-token";
import { glassIconClass } from "@/lib/ui";

/** Slot at the right of the ficha's top bar: the Diario chip (when logging) and Compartir. */
export const fichaTrailing = (catalogId: string, name: string, year: number | null, chip?: ReactNode) => (
  <div className="pointer-events-auto flex items-center gap-2">
    {chip}
    <FichaShare catalogId={catalogId} name={name} year={year} />
  </div>
);

/**
 * Compartir en la ficha (FIL-I67-2): the system sheet with title, year and the
 * public page of the film (signed here, on the server); without a sheet the
 * link is copied. The page only shows catalog data, so it exposes no personal row.
 */
export const FichaShare = ({ catalogId, name, year }: { catalogId: string; name: string; year: number | null }) => (
  <ShareButton
    path={sharePath("titulo", catalogId)}
    title={name}
    text={year ? `${name} (${year}) en Filmia` : `${name} en Filmia`}
    fileName="filmia.png"
    ariaLabel={`Compartir ${name}`}
    className={cn(glassIconClass, "size-10")}
  >
    <ShareIcon className="size-[18px]" />
  </ShareButton>
);
