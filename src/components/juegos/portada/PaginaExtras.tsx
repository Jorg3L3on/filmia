import "@/components/juegos/portada/extras.css";
import type { ComponentProps, ReactNode } from "react";
import { NavLabel } from "@/components/NavOriginTracker";
import { BackDisc } from "@/components/PageHeader";
import { cn } from "@/lib/cn";
import { JUEGOS_PATH } from "@/lib/juegos/core";

/**
 * One page inside Extras (FIL-142): the game's tint behind, the glass disc to go back, a quiet
 * rótulo and the title. The title and the rótulo go down a line when they do not fit.
 */
export const PaginaExtras = ({
  tinte,
  titulo,
  rotulo,
  nav = titulo,
  volver = JUEGOS_PATH,
  volverLabel = "Volver a Extras",
  lado,
  className,
  children,
  ...rest
}: {
  tinte: string;
  titulo: string;
  rotulo: ReactNode;
  /** What the way back calls this page. */
  nav?: string;
  volver?: string;
  volverLabel?: string;
  /** Beside the title. */
  lado?: ReactNode;
} & ComponentProps<"div">) => (
  <div className={cn("ex ex-pagina", className)} data-tinte={tinte} {...rest}>
    <div className="ex-ambiente" aria-hidden="true" />
    <NavLabel label={nav} />
    <header className="ex-pagina-cabeza">
      <BackDisc href={volver} label={volverLabel} />
      <div className="min-w-0 flex-1">
        <p className="ex-rotulo">{rotulo}</p>
        <h1 className="ex-sf">{titulo}</h1>
      </div>
      {lado}
    </header>
    {children}
  </div>
);
