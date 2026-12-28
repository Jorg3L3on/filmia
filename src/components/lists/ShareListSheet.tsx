"use client";

import { useId, useRef, useState, useTransition, type ReactNode } from "react";
import { createInvite } from "@/app/actions/list-sharing";
import { Sheet, SheetHandle } from "@/components/Sheet";
import type { ListInviteKind, ListRole } from "@/db/enums";
import { actionErrorMessage } from "@/lib/action-answer";
import { cn } from "@/lib/cn";
import {
  GROUP_MAX_USES_DEFAULT,
  GROUP_MAX_USES_MAX,
  GROUP_MAX_USES_MIN,
} from "@/lib/list-invite-limits";
import { showToast } from "@/lib/toast";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";
import { SegmentActionTooltip, segmentActionCompactClass } from "@/components/SegmentAction";
import { ShareIcon } from "@/components/share/ShareButton";
import { buttonClass, focusRing, glassIconClass } from "@/lib/ui";

const optionClass = (selected: boolean) =>
  cn(
    "vidrio press-scale flex w-full flex-col items-start justify-start !rounded-2xl px-4 py-3 text-left",
    selected && "vidrio-elegido",
    focusRing,
  );

const Option = ({
  selected,
  onSelect,
  title,
  hint,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  hint: string;
}) => (
  <button type="button" role="radio" aria-checked={selected} onClick={onSelect} className={optionClass(selected)}>
    <span className="text-base font-semibold leading-tight">{title}</span>
    <span className="mt-0.5 text-sm font-normal leading-snug opacity-80">{hint}</span>
  </button>
);

const WhatsAppLogo = () => (
  <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="currentColor" aria-hidden="true">
    <path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.96L2 22l5.17-1.5A9.93 9.93 0 1 0 12.04 2Zm0 1.8a8.13 8.13 0 1 1-4.3 15.02l-.32-.2-2.86.83.85-2.78-.21-.33A8.12 8.12 0 0 1 12.04 3.8Zm-3.5 4.3c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.23.9 2.43 1.03 2.6.13.16 1.75 2.8 4.32 3.8 2.13.84 2.57.67 3.03.63.46-.04 1.49-.6 1.7-1.2.21-.58.21-1.08.15-1.19-.06-.1-.23-.16-.48-.29-.25-.12-1.49-.73-1.72-.81-.23-.09-.4-.13-.57.12-.16.25-.65.81-.8.98-.14.17-.29.19-.54.06-.25-.12-1.06-.39-2.02-1.24a7.6 7.6 0 0 1-1.4-1.74c-.14-.25-.01-.39.11-.51.12-.11.25-.3.38-.44.12-.15.16-.25.25-.42.08-.17.04-.31-.02-.44-.07-.12-.56-1.37-.78-1.87-.2-.48-.41-.42-.57-.43l-.52-.01Z" />
  </svg>
);

const Block = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="space-y-2">
    <p className="text-sm font-semibold text-fog">{label}</p>
    <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-2">
      {children}
    </div>
  </div>
);

/**
 * Canvas 1·2/1·3: two decisions (what they can do, who the link is for) and
 * WhatsApp. Every link ends in a request the owner approves. A personal link
 * is made per send; a group link is made once per sheet and reused.
 */
export const ShareListSheet = ({
  listId,
  listName,
  roles,
  publicShare,
  triggerLabel = "Compartir",
  compact = false,
  open: openProp,
  onOpenChange,
  hideTrigger = false,
}: {
  listId: string;
  listName: string;
  /** What this list can be shared as: Favoritas only VIEWER. */
  roles: ListRole[];
  /** The read-only public link that already existed (/compartir/lista), kept as is. */
  publicShare?: ReactNode;
  /** «Compartir» on the list; «Invitar a alguien más» in Miembros. */
  triggerLabel?: string;
  /** Round disc, same size as the other list actions. */
  compact?: boolean;
  /** Controlled open (list «···» menu, FIL-I44-2). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Opened from elsewhere: render only the sheet. */
  hideTrigger?: boolean;
}) => {
  const headingId = useId();
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
  };
  const [role, setRole] = useState<ListRole>(roles.includes("EDITOR") ? "EDITOR" : "VIEWER");
  const [kind, setKind] = useState<ListInviteKind>("PERSONAL");
  const [maxUses, setMaxUses] = useState(GROUP_MAX_USES_DEFAULT);
  const [isPending, startTransition] = useTransition();
  const groupLink = useRef<{ key: string; url: Promise<string> } | null>(null);

  const linkUrl = (): Promise<string> => {
    const make = async () => {
      const result = await createInvite(listId, { kind, role, maxUses });
      if (!result.ok) {
        throw new Error(result.error);
      }
      return new URL(result.path, window.location.origin).toString();
    };
    // While the sheet is open, the same options give the same link (UX-13): a second «Copiar
    // enlace» copies the personal link not used yet instead of minting a stray one. Closing the
    // sheet, or changing «Qué pueden hacer», starts a new one.
    const key = kind === "GROUP" ? `${kind}:${role}:${maxUses}` : `${kind}:${role}`;
    if (groupLink.current?.key !== key) {
      groupLink.current = { key, url: make() };
    }
    return groupLink.current.url;
  };

  const closeSheet = () => {
    groupLink.current = null;
    setOpen(false);
  };

  const message = (url: string) =>
    `Te invito a mi lista «${listName}» en Filmia. ${role === "EDITOR" ? "Puedes agregar películas 🍿" : "Échale un ojo 🍿"} ${url}`;

  const fail = (caught: unknown) => {
    groupLink.current = null;
    showActionError({
      title: TOAST_COPY.couldNotCreateLink,
      description: actionErrorMessage(caught, "No se pudo crear el enlace."),
    });
  };

  const sendWhatsApp = () =>
    startTransition(async () => {
      try {
        const url = await linkUrl();
        window.location.href = `https://wa.me/?text=${encodeURIComponent(message(url))}`;
      } catch (caught) {
        fail(caught);
      }
    });

  const copy = () => {
    const url = linkUrl();
    startTransition(async () => {
      try {
        // Safari keeps the tap's permission only for a write started inside it.
        if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
          await navigator.clipboard.write([
            new ClipboardItem({ "text/plain": url.then((value) => new Blob([value], { type: "text/plain" })) }),
          ]);
        } else {
          await navigator.clipboard.writeText(await url);
        }
        showToast({
          title: TOAST_COPY.linkCopied,
          description: kind === "PERSONAL" ? "Sirve una vez y vence en 7 días." : `Hasta ${maxUses} personas.`,
        });
      } catch (caught) {
        fail(caught);
      }
    });
  };

  return (
    <>
      {hideTrigger ? null : (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={triggerLabel}
        className={cn(
          compact
            ? segmentActionCompactClass
            : buttonClass({ variant: "primary", className: "press-scale gap-2" }),
        )}
      >
        {compact ? (
          <>
            <ShareIcon className="size-5" />
            <SegmentActionTooltip label={triggerLabel} />
          </>
        ) : (
          <>
            <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
              <path d="M16 8a3 3 0 1 0-2.8-4M8 12a3 3 0 1 0 0 .01M16 16a3 3 0 1 0 0 .01M10.6 10.7l2.8-1.6M10.6 13.3l2.8 1.6" />
            </svg>
            {triggerLabel}
          </>
        )}
      </button>
      )}
      <Sheet open={open} onClose={closeSheet} labelledBy={headingId} align="bottom" dragDismiss portal>
        <div className="space-y-5 px-5 pb-4 pt-3">
          <div className="flex flex-col items-center">
            <SheetHandle />
          </div>
          <div className="space-y-1">
            <h2 id={headingId} className="font-serif text-xl text-paper">
              Compartir «{listName}»
            </h2>
            <p className="text-sm text-fog">Cada persona te pide entrar y tú la apruebas.</p>
          </div>

          {roles.length > 1 ? (
            <Block label="Qué pueden hacer">
              <Option selected={role === "VIEWER"} onSelect={() => setRole("VIEWER")} title="Solo ver" hint="Ve la lista" />
              <Option selected={role === "EDITOR"} onSelect={() => setRole("EDITOR")} title="Puede editar" hint="Agrega y quita" />
            </Block>
          ) : (
            <p className="vidrio-panel px-4 py-3 text-sm text-fog">
              Favoritas se comparte <strong className="text-paper">solo para ver</strong>.
            </p>
          )}

          <Block label="Tipo de link">
            <Option
              selected={kind === "PERSONAL"}
              onSelect={() => setKind("PERSONAL")}
              title="Para una persona"
              hint="Sirve una sola vez y vence en 7 días."
            />
            <Option
              selected={kind === "GROUP"}
              onSelect={() => setKind("GROUP")}
              title="Para un grupo"
              hint="Varias personas con el mismo link. Lo apagas cuando quieras."
            />
          </Block>

          {kind === "GROUP" ? (
            <div className="flex items-center justify-between vidrio-panel py-2 pl-4 pr-2">
              <span className="text-sm text-paper">Máximo de personas</span>
              <span className="inline-flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Menos personas"
                  disabled={maxUses <= GROUP_MAX_USES_MIN}
                  onClick={() => setMaxUses((value) => Math.max(GROUP_MAX_USES_MIN, value - 1))}
                  className={cn(glassIconClass, "size-11 text-xl disabled:opacity-40")}
                >
                  −
                </button>
                <span className="w-6 text-center text-base font-semibold tabular-nums text-paper" aria-live="polite">
                  {maxUses}
                </span>
                <button
                  type="button"
                  aria-label="Más personas"
                  disabled={maxUses >= GROUP_MAX_USES_MAX}
                  onClick={() => setMaxUses((value) => Math.min(GROUP_MAX_USES_MAX, value + 1))}
                  className={cn(glassIconClass, "size-11 text-xl disabled:opacity-40")}
                >
                  +
                </button>
              </span>
            </div>
          ) : null}

          <div className="space-y-2">
            <button
              type="button"
              onClick={sendWhatsApp}
              disabled={isPending}
              className={buttonClass({ variant: "primary", size: "lg", className: "press-scale w-full gap-2.5" })}
            >
              <WhatsAppLogo />
              Compartir por WhatsApp
            </button>
            <button
              type="button"
              onClick={copy}
              disabled={isPending}
              className={buttonClass({ variant: "secondary", size: "lg", className: "press-scale w-full" })}
            >
              Copiar enlace
            </button>
          </div>
          {publicShare ? (
            <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-4 text-sm text-fog">
              <span>¿Solo quieres enseñarla? Manda la vista pública, sin unirse.</span>
              {publicShare}
            </div>
          ) : null}
        </div>
      </Sheet>
    </>
  );
};
