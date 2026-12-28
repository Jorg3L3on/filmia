"use client";

import Link from "next/link";
import { useRef, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import type { FilaTitulo } from "@/lib/filas/types";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { useLongPress } from "@/lib/motion";
import { previewFichaHref } from "@/lib/title-preview";
import { focusRing } from "@/lib/ui";

/** The small parts Para ti's rows are made of: icons, the ring, and a cover that can be held. */

const Trazo = ({ d, size = 20, width = 1.9, className }: { d: string; size?: number; width?: number; className?: string }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" className={cn("shrink-0", className)} aria-hidden="true">
    <path d={d} />
  </svg>
);

export const Chispa = () => (
  <Trazo d="M10.5 4c.55 3.6 2.1 5.15 5.7 5.7-3.6.55-5.15 2.1-5.7 5.7-.55-3.6-2.1-5.15-5.7-5.7 3.6-.55 5.15-2.1 5.7-5.7ZM17.25 14.5c.25 1.6.95 2.3 2.5 2.5-1.55.25-2.25.95-2.5 2.5-.25-1.55-.95-2.25-2.5-2.5 1.55-.2 2.25-.9 2.5-2.5Z" />
);
export const Puntos = () => <Trazo d="M6 12h.01M12 12h.01M18 12h.01" width={3} />;
export const Flecha = () => <Trazo d="m9 6 6 6-6 6" size={18} width={2.2} className="fl-flecha" />;
export const Atras = () => <Trazo d="M19 12H5M11 6l-6 6 6 6" width={2} />;
export const Papelera = () => <Trazo d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.5 11v5M13.5 11v5" width={1.8} />;
export const Palomita = ({ size = 15, width = 3 }: { size?: number; width?: number }) => <Trazo d="m5 12.5 4.5 4.5L19 7.5" size={size} width={width} />;
export const Mas = () => <Trazo d="M12 5v14M5 12h14" size={23} />;
export const Abajo = () => <Trazo d="M12 5v14M6 13l6 6 6-6" size={22} />;
export const Tache = ({ size = 22 }: { size?: number }) => <Trazo d="M6 6l12 12M18 6 6 18" size={size} />;
export const Luna = () => <Trazo d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z" size={22} />;
export const ListaMas = () => <Trazo d="M4 7h11M4 12h11M4 17h7M18 14v6M15 17h6" size={22} />;
export const Pulgar = ({ abajo = false }: { abajo?: boolean }) => (
  <Trazo d="M7 10.5 11 4a2 2 0 0 1 2 2.3L12.4 10H18a2 2 0 0 1 2 2.4l-1.1 5.5a2 2 0 0 1-2 1.6H7zM7 10.5H4v9h3" size={22} className={abajo ? "rotate-180" : undefined} />
);

/** «3/6»: how much of a route, or of a person's work, is already seen. */
export const Anillo = ({ seen, total, grande = false }: { seen: number; total: number; grande?: boolean }) => {
  const length = 106.8;
  return (
    <span role="img" aria-label={`Viste ${seen} de ${total}`} className={cn("fl-anillo", grande && "is-grande", total > 99 && "is-largo")}>
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="17" />
        <circle cx="20" cy="20" r="17" className="fl-anillo-va" strokeDasharray={length} strokeDashoffset={length * (1 - (total > 0 ? seen / total : 0))} />
      </svg>
      <span>
        {seen}/{total}
      </span>
    </span>
  );
};

/** The service's logo on the top right corner of a cover. */
export const LogoPortada = ({ platform, size = 22 }: { platform: FilaTitulo["platform"]; size?: number }) =>
  platform ? (
    <span className="fl-logo">
      <PlatformLogo platform={platform} size={size} className="rounded-[6px]" />
      <span className="sr-only">En {PLATFORM_SERVICE_LABEL[platform]}</span>
    </span>
  ) : null;

export type AlSostener = (title: FilaTitulo) => void;

/** A cover: a tap opens the ficha, holding it (or a right click) opens the peek. */
export const Portada = ({
  title,
  sizes,
  priority = false,
  onHold,
  logo = true,
  children,
}: {
  title: FilaTitulo;
  sizes: string;
  priority?: boolean;
  onHold?: AlSostener;
  logo?: boolean;
  children?: ReactNode;
}) => {
  const fired = useRef(false);
  const hold = useLongPress(() => {
    if (!onHold) return;
    fired.current = true;
    navigator.vibrate?.(8);
    onHold(title);
  });
  return (
    <Link
      href={previewFichaHref(title.kind, title.tmdbId)}
      prefetch={false}
      draggable={false}
      className={cn("fl-portada press-scale", title.seen && "is-vista", focusRing)}
      data-titulo={title.key}
      {...hold}
      onPointerDown={(event: PointerEvent) => {
        fired.current = false;
        hold.onPointerDown(event);
      }}
      onClickCapture={(event: MouseEvent) => {
        // The hold already opened the peek: letting go is not a tap.
        if (!fired.current) return;
        fired.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
      onContextMenu={(event: MouseEvent) => {
        if (!onHold) return;
        event.preventDefault();
        if (!fired.current) onHold(title);
      }}
    >
      <PosterImage name={title.name} posterPath={title.posterPath} ratio="fill" sizes={sizes} priority={priority} responsive={priority} className="fl-portada-img" />
      <span className="sr-only">{title.name}</span>
      {logo ? <LogoPortada platform={title.platform} /> : null}
      {title.seen ? (
        <span className="fl-vista">
          <Palomita />
          <span className="sr-only">Ya la viste</span>
        </span>
      ) : null}
      {children}
    </Link>
  );
};
