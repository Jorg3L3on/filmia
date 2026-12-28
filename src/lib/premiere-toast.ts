import type { TitleKind } from "@/db";
import type { ToastPayload } from "@/lib/toast";

/**
 * «Avísame» on a person's coming film (FIL-149): the toast says both things that happened, that it
 * is in Quiero ver and that a warning comes. Null for anything already out: the usual toast. No day
 * here: TMDB's date is not always the one in Mexico, and the warning goes by that one.
 */
export const premiereToast = (
  entry: { kind: TitleKind; name: string; date?: string | null },
  today: string,
  pushOnThisDevice: boolean,
): (Pick<ToastPayload, "title" | "description"> & { needsPush: boolean }) | null =>
  entry.kind === "MOVIE" && entry.date && entry.date > today
    ? {
        title: "Añadida a Quiero ver",
        description: pushOnThisDevice
          ? `Te avisamos cuando se estrene «${entry.name}».`
          : `Enciende los avisos en Perfil para saber cuándo se estrena «${entry.name}».`,
        needsPush: !pushOnThisDevice,
      }
    : null;
