"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { MenuDisc, menuRowClass, MenuRowText } from "@/components/lists/MenuRow";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { useFilmiaListFollow } from "@/components/filmia-lists/follow/useFilmiaListFollow";
import { cn } from "@/lib/cn";
import { showToast } from "@/lib/toast";
import { buttonClass, focusRing, glassIconClass } from "@/lib/ui";

/**
 * The «⋯» menu of a Filmia list, on the phone: the list's own actions live here, so the top of the
 * page stays short and the folded bar has room. «Todas a Quiero ver», «Seguir» (the folded bar has
 * no room for it), «Compartir la lista» and the whole description.
 */
const OPEN_EVENT = "filmia:list-menu";

export const openFilmiaListMenu = () => window.dispatchEvent(new Event(OPEN_EVENT));

const dotsIcon = (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <circle cx="5" cy="12" r="1.9" />
    <circle cx="12" cy="12" r="1.9" />
    <circle cx="19" cy="12" r="1.9" />
  </svg>
);

/** A glass disc, like the back button. Phone only: on wider screens the actions stay in view. */
export const FilmiaListMenuButton = ({ className }: { className?: string }) => (
  <button
    type="button"
    onClick={openFilmiaListMenu}
    aria-label="Más acciones de la lista"
    aria-haspopup="dialog"
    data-part="filmia-list-menu-button"
    className={cn(glassIconClass, "size-11 sm:hidden", className)}
  >
    {dotsIcon}
  </button>
);

type SheetProps = {
  slug: string;
  name: string;
  attribution: string;
  description: string | null;
  following: boolean;
  count: number;
  seen: number;
  posterUrl: string | null;
  addable: boolean;
  adding: boolean;
  onAddAll: () => void;
};

export const FilmiaListMenuSheet = ({ slug, name, attribution, description, following: initialFollowing, count, seen, posterUrl, addable, adding, onAddAll }: SheetProps) => {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const follow = useFilmiaListFollow(slug, initialFollowing);

  useEffect(() => {
    const onOpen = () => {
      setReading(false);
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  const close = () => setOpen(false);

  const share = async () => {
    const url = window.location.href.split("#")[0];
    try {
      if (navigator.share) {
        await navigator.share({ title: name, url });
        close();
        return;
      }
      await navigator.clipboard.writeText(url);
      showToast({ title: "Copiamos el enlace de la lista." });
      close();
    } catch {
      // Cancelled share sheet, or no clipboard: nothing to say.
    }
  };

  return (
    <Sheet open={open} onClose={close} labelledBy={titleId} align="bottom">
      <div className="flex flex-col px-2 pt-3 pb-2" data-part="filmia-list-menu">
        <SheetHandle className="self-center" />
        <div className="mb-1.5 flex items-center gap-3 border-b border-white/[0.07] px-3 pt-2 pb-3.5">
          {posterUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- a small cover; already in the cache
            <img src={posterUrl} alt="" className="h-[54px] w-9 shrink-0 rounded-md object-cover" />
          ) : null}
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id={titleId} className="font-serif text-lg leading-tight font-semibold text-paper">
              {name}
            </h2>
            <p className="text-sm text-fog tabular-nums">
              {attribution} · {count === 1 ? "1 película" : `${count} películas`} · {seen === 1 ? "1 vista" : `${seen} vistas`}
            </p>
          </div>
        </div>

        {reading && description ? (
          <div className="px-3 pt-1 pb-3">
            <p className="text-[15px] leading-relaxed text-paper/85">{description}</p>
            <button type="button" onClick={() => setReading(false)} className={cn("mt-3 rounded-full inline-flex min-h-11 items-center text-sm font-semibold text-paper", focusRing)}>
              ‹ Volver
            </button>
          </div>
        ) : (
          <>
            <Row
              onClick={() => {
                onAddAll();
                close();
              }}
              disabled={!addable || adding}
              icon={
                addable ? (
                  <>
                    <path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                    <path d="M12 7v6M9 10h6" />
                  </>
                ) : (
                  <path d="M20 6 9 17l-5-5" />
                )
              }
              title={addable ? "Todas a Quiero ver" : "Todas están en Quiero ver"}
              detail={addable ? "Suma las que aún no viste ni guardaste" : undefined}
            />
            <Row
              onClick={follow.toggle}
              disabled={follow.pending}
              pressed={follow.following}
              icon={
                follow.following ? (
                  <path d="M20 6 9 17l-5-5" />
                ) : (
                  <>
                    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                  </>
                )
              }
              title={follow.following ? "Siguiendo esta lista" : "Seguir esta lista"}
              detail={follow.following ? "Toca para dejar de seguirla" : "Te avisamos cuando sume películas"}
            />
            <Row
              onClick={share}
              icon={
                <>
                  <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
                  <path d="M16 6l-4-4-4 4M12 2v13" />
                </>
              }
              title="Compartir la lista"
            />
            {description ? <Row onClick={() => setReading(true)} icon={<path d="M4 6h16M4 12h16M4 18h10" />} title="Leer la descripción" /> : null}
          </>
        )}

        <button type="button" onClick={close} className={buttonClass({ variant: "secondary", size: "lg", className: "press-scale mx-1.5 mt-2.5" })}>
          Cerrar
        </button>
      </div>
    </Sheet>
  );
};

const Row = ({ onClick, icon, title, detail, disabled = false, pressed }: { onClick: () => void; icon: ReactNode; title: string; detail?: string; disabled?: boolean; pressed?: boolean }) => (
  <button type="button" onClick={onClick} disabled={disabled} aria-pressed={pressed} className={menuRowClass}>
    <MenuDisc>
      <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {icon}
      </svg>
    </MenuDisc>
    <MenuRowText title={title} hint={detail} />
  </button>
);
