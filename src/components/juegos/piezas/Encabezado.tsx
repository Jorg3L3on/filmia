import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Ic } from "@/components/juegos/piezas/Ic";
import { BotonSonido } from "@/components/juegos/piezas/Sonido";
import { cn } from "@/lib/cn";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import "@/components/juegos/juegos.css";
import "@/components/juegos/otros.css";

/** Every game's header (FIL-I96): back, the name with its detail in a lighter weight, and what the game counts. */
export const Encabezado = ({
  titulo,
  detalle,
  derecha,
  volver = JUEGOS_PATH,
  volverLabel = "Volver a Extras",
  sonido = false,
  className,
}: {
  titulo: string;
  detalle?: string;
  derecha?: ReactNode;
  volver?: string;
  volverLabel?: string;
  /** The game has sound: shows the mute button. */
  sonido?: boolean;
  className?: string;
}) => (
  <header className={cn("jg-cabeza", className)} data-juego="encabezado">
    <Link href={volver} aria-label={volverLabel} className="jg-cabeza-boton jg-press">
      <Ic name="atras" size={24} />
    </Link>
    <h1>
      <span className="jg-cabeza-titulo">{titulo}</span>
      {detalle ? <span className="jg-cabeza-detalle"> {detalle}</span> : null}
    </h1>
    {derecha ? <div className="jg-cabeza-derecha">{derecha}</div> : null}
    {sonido ? <BotonSonido /> : null}
  </header>
);

/** A poster blurred until only its colors are left. */
export const Lavado = ({ src }: { src: string | null }) => (
  <div className="jg-lavado" aria-hidden="true">
    {/* eslint-disable-next-line @next/next/no-img-element -- a blurred decoration straight from TMDB, never optimized. */}
    {src ? <img key={src} src={src} alt="" className="jg-lavado-entra" /> : null}
  </div>
);

/** The whole viewport for one game, on a phone or a computer (FIL-I96). */
export const Juego = ({ className, children, ...rest }: ComponentProps<"div">) => (
  <div className={cn("jg jg-juego", className)} {...rest}>
    {children}
  </div>
);
