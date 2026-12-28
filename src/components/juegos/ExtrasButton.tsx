import Link from "next/link";
import { JuegosIcon } from "@/components/juegos/JuegosIcon";
import { cn } from "@/lib/cn";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import { focusRing } from "@/lib/ui";

/**
 * Extras' door on Inicio (FIL-I85-1; it used to open the mood row over the deck, FIL-I50-2).
 * 44 px tall for the finger. `fresh` lights the «nuevo» dot.
 */
export const ExtrasButton = ({ fresh, className }: { fresh: boolean; className?: string }) => (
  <Link
    href={`${JUEGOS_PATH}?desde=boton`}
    className={cn("btn-cristal press-scale relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full pl-3 pr-4 text-sm font-semibold", focusRing, className)}
    data-juegos-entry="boton"
  >
    <JuegosIcon className="size-[1.15rem]" />
    Extras
    {fresh ? (
      <>
        <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-[2.5px] border-canvas bg-white" />
        <span className="sr-only">, hay algo nuevo</span>
      </>
    ) : null}
  </Link>
);
