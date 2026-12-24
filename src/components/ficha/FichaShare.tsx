import type { ReactNode } from "react";
import { ShareButton, ShareIcon } from "@/components/share/ShareButton";
import { cn } from "@/lib/cn";
import type { SharedTitle } from "@/lib/share";
import { titleCardVersion } from "@/lib/share-card-version";
import { sharePath } from "@/lib/share-token";
import { glassIconClass } from "@/lib/ui";

type FichaShareTitle = Pick<SharedTitle, "name" | "year" | "kind" | "posterPath" | "overview"> & { catalogId: string };

/** Slot at the right of the ficha's top bar: the Diario chip (when logging) and Compartir. */
export const fichaTrailing = (title: FichaShareTitle, chip?: ReactNode) => (
  <div className="pointer-events-auto flex items-center gap-2">
    {chip}
    <FichaShare title={title} />
  </div>
);

/**
 * Compartir en la ficha (FIL-I67-2): the system sheet with title, year and the
 * public page of the film (signed here, on the server); without a sheet the
 * link is copied. The page only shows catalog data, so it exposes no personal row.
 */
export const FichaShare = ({ title }: { title: FichaShareTitle }) => (
  <ShareButton
    path={sharePath("titulo", title.catalogId)}
    cardVersion={titleCardVersion(title)}
    title={title.name}
    text={title.year ? `${title.name} (${title.year}) en Filmia` : `${title.name} en Filmia`}
    fileName="filmia.jpg"
    ariaLabel={`Compartir ${title.name}`}
    className={cn(glassIconClass, "size-10")}
  >
    <ShareIcon className="size-[18px]" />
  </ShareButton>
);
