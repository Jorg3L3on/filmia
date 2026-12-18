import Link from "next/link";
import { JuegosIcon } from "@/components/juegos/JuegosIcon";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/**
 * Inicio's top row: Extras on the left (with the «hay algo nuevo» dot); the avatar floats at the
 * right on the phone and sits in the header on desktop, so the row leaves that corner free.
 */
export const InicioTop = ({ fresh }: { fresh: boolean }) => (
  <div className="flex min-h-11 items-center">
    <Link
      href={`${JUEGOS_PATH}?desde=boton`}
      data-juegos-entry="inicio"
      className={cn(
        "press-scale relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent pl-3 pr-3.5 text-sm font-semibold text-ink shadow-[inset_0_1px_0_rgba(255,255,255,.38),0_12px_24px_-12px_rgba(255,122,69,.85)] transition-colors hover:bg-accent-hover",
        focusRing,
      )}
    >
      <JuegosIcon className="size-[1.15rem]" />
      Extras
      {fresh ? (
        <>
          <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-[2.5px] border-canvas bg-star" />
          <span className="sr-only">, hay algo nuevo</span>
        </>
      ) : null}
    </Link>
  </div>
);
