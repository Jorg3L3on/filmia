import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** Buscar's one heading for a row or a wall, and the small word at its right («Borrar», «Ver Diario»). */
export const rowTitleClass = "text-base font-semibold leading-tight text-paper";
/** A 44 px box around a small word (FIL-I22-5); the negative margin keeps the baseline where it was. */
export const rowActionClass = cn("-my-3 -mr-2 flex h-11 items-center rounded-md px-2 text-sm text-paper/75 hover:text-paper", focusRing);

/** Under a poster or a face: the name, and the quiet line below it. */
export const captionClass = "line-clamp-2 text-sm leading-[1.125rem] text-paper";
export const subcaptionClass = "-mt-1.5 truncate text-sm leading-[1.125rem] text-paper/68";

/** A ✕ that looks 28 px and takes a 44 px finger: the disc is this class, inside a `size-11` button. */
export const smallDiscClass = "vidrio flex size-7 items-center justify-center bg-[#14181d]/80 text-paper backdrop-blur";
