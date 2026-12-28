"use client";

import { useRef } from "react";
import { createPortal } from "react-dom";
import { LogoPortada, Mas, Palomita, Tache } from "@/components/para-ti/filas/piezas";
import { useWatchIds } from "@/components/para-ti/ParaTiCarta";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
import { useOverlayLayer } from "@/components/useOverlayLayer";
import { cn } from "@/lib/cn";
import type { FilaTitulo } from "@/lib/filas/types";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { platformOpenHref } from "@/lib/provider-links";
import { focusRing } from "@/lib/ui";

/** Holding a cover: the poster large, three things to do with it, and the way to watch it now. */
export const Vistazo = ({ title, onClose, onSave, onSeen, onDismiss }: { title: FilaTitulo; onClose: () => void; onSave: () => void; onSeen: () => void; onDismiss?: () => void }) => {
  const panelRef = useRef<HTMLDivElement>(null);
  useOverlayLayer({ open: true, onClose, panelRef });
  const ids = useWatchIds(title, title.platform != null);
  const href = title.platform ? platformOpenHref(title.platform, title.name, ids, title.kind) : null;
  return createPortal(
    <div className="fl-vistazo" data-para-ti="vistazo">
      <button type="button" tabIndex={-1} aria-label="Cerrar" className="fl-vistazo-fondo" onClick={onClose} />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label={title.name} tabIndex={-1} className="fl-vistazo-caja">
        <div className="fl-vistazo-poster">
          <PosterImage name={title.name} posterPath={title.posterPath} ratio="fill" tmdbSize="w500" sizes="300px" responsive priority />
          <LogoPortada platform={title.platform} size={30} />
        </div>
        <div className="fl-vistazo-hacer">
          <button type="button" className={cn("cine-disco press-scale", focusRing)} aria-label={title.saved ? "Ya está en tu Quiero ver" : "Guardar en Quiero ver"} aria-pressed={title.saved} disabled={title.saved} onClick={onSave}>
            <Mas />
          </button>
          {title.seen ? null : (
            <button type="button" className={cn("cine-disco press-scale", focusRing)} aria-label="Ya la vi" onClick={onSeen}>
              <Palomita size={23} width={2} />
            </button>
          )}
          {onDismiss ? (
            <button type="button" className={cn("cine-disco press-scale", focusRing)} aria-label="No me interesa" onClick={onDismiss}>
              <Tache size={23} />
            </button>
          ) : null}
        </div>
        {href && title.platform ? (
          <a href={href} target="_blank" rel="noopener noreferrer" className={cn("cine-cristal press-scale fl-ver", focusRing)} aria-label={`Ver ahora ${title.name} en ${PLATFORM_SERVICE_LABEL[title.platform]}`}>
            <PlatformLogo platform={title.platform} size={28} className="rounded-[7px]" />
            Ver ahora
          </a>
        ) : null}
      </div>
    </div>,
    document.body,
  );
};
