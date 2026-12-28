"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { copyLink, isAbort } from "@/components/share/ShareButton";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { cn } from "@/lib/cn";
import { isAppleMobile } from "@/lib/push-support";
import { TOP_IMAGE_INCOMPLETE, topAlt, topFileName } from "@/lib/share-top";
import type { TopParaCompartir } from "@/lib/share-top-store";
import { showActionError } from "@/lib/toast-alerts";
import { buttonClass } from "@/lib/ui";

/** The image takes a second or two; past this the sheet says it is slow, and later it gives up. */
const SLOW_MS = 6_000;
const LIMIT_MS = 30_000;

type Imagen = { file: File; url: string };
type Vista =
  | { status: "cargando" | "lenta" | "fallo" | "sinred" }
  /** `incompleta`: a poster that exists did not load and its name stands in its place. */
  | { status: "lista"; imagen: Imagen; incompleta: boolean };

const canShareImage = () => {
  const probe = new File([""], "filmia.jpg", { type: "image/jpeg" });
  return typeof navigator.share === "function" && navigator.canShare?.({ files: [probe] }) === true;
};

/**
 * «Compartir» of «Tu top del año» (FIL-154): shows the very image that will leave the phone, lets
 * the person pick another of their years, and then sends it, saves it or copies the public link.
 * The image goes alone, with no text or link: with them, iPhones hand some apps only the text. It is
 * already here when the button turns on because iOS opens its sheet only inside the tap.
 */
export const CompartirTop = ({
  tops,
  year,
  className,
  ariaLabel,
  children,
}: {
  /** Every top of the person with films in it. */
  tops: readonly TopParaCompartir[];
  /** The one this button stands next to. */
  year: number;
  className?: string;
  ariaLabel?: string;
  children: ReactNode;
}) => {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState(year);
  const [vista, setVista] = useState<Vista>({ status: "cargando" });
  const [phone, setPhone] = useState({ share: false, apple: false });
  const images = useRef(new Map<string, Imagen>());
  const urls = useRef<string[]>([]);
  const run = useRef<AbortController | null>(null);

  useEffect(() => {
    const made = urls.current;
    return () => {
      run.current?.abort();
      made.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  if (!tops.some((top) => top.year === year)) {
    return null;
  }
  const top = tops.find((one) => one.year === chosen) ?? tops[0]!;

  const load = async (wanted: TopParaCompartir) => {
    run.current?.abort();
    const known = images.current.get(wanted.version);
    if (known) {
      setVista({ status: "lista", imagen: known, incompleta: false });
      return;
    }
    const own = new AbortController();
    run.current = own;
    setVista({ status: "cargando" });
    const slow = window.setTimeout(() => setVista({ status: "lenta" }), SLOW_MS);
    const limit = window.setTimeout(() => own.abort(), LIMIT_MS);
    own.signal.addEventListener("abort", () => window.clearTimeout(slow));
    try {
      const response = await fetch(`${wanted.path}/historia?v=${wanted.version}`, { signal: own.signal });
      if (!response.ok) {
        throw new Error(String(response.status));
      }
      const file = new File([await response.blob()], topFileName(wanted.year), { type: "image/jpeg" });
      if (run.current !== own) {
        return;
      }
      const imagen = { file, url: URL.createObjectURL(file) };
      urls.current.push(imagen.url);
      const incompleta = response.headers.has(TOP_IMAGE_INCOMPLETE);
      if (!incompleta) {
        images.current.set(wanted.version, imagen);
      }
      setVista({ status: "lista", imagen, incompleta });
    } catch {
      if (run.current === own) {
        setVista({ status: navigator.onLine ? "fallo" : "sinred" });
      }
    } finally {
      window.clearTimeout(slow);
      window.clearTimeout(limit);
    }
  };

  const show = () => {
    const mine = tops.find((one) => one.year === year);
    if (!mine) {
      return;
    }
    setPhone({ share: canShareImage(), apple: isAppleMobile(navigator.userAgent, navigator.maxTouchPoints) });
    setChosen(year);
    setOpen(true);
    void load(mine);
  };

  const close = () => {
    run.current?.abort();
    run.current = null;
    setOpen(false);
  };

  const imagen = vista.status === "lista" ? vista.imagen : null;

  const share = () => {
    if (!imagen) {
      return;
    }
    navigator.share({ files: [imagen.file] }).catch((error: unknown) => {
      // The person closed the system's sheet, or tapped twice.
      if (isAbort(error) || (error instanceof DOMException && error.name === "InvalidStateError")) {
        return;
      }
      setPhone((now) => ({ ...now, share: false }));
      showActionError({ title: "No se pudo abrir el menú de compartir", description: "Guarda la imagen o copia el enlace." });
    });
  };

  const save = () => {
    if (!imagen) {
      return;
    }
    const link = document.createElement("a");
    link.href = imagen.url;
    link.download = imagen.file.name;
    link.click();
  };

  const retry = (
    <button type="button" onClick={() => void load(top)} className={buttonClass({ variant: "secondary", size: "sm", className: "press-scale" })}>
      Reintentar
    </button>
  );
  const secondary = buttonClass({ variant: "secondary", className: "press-scale min-w-0 flex-1 px-3" });

  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={ariaLabel} onClick={show} className={className}>
        {children}
      </button>
      <Sheet open={open} onClose={close} labelledBy={titleId} align="center" layer="top">
        <SheetHandle className="mt-3" />
        <div className="flex min-h-0 flex-col gap-3.5 overflow-y-auto overscroll-contain px-5 pt-1">
          <h2 id={titleId} className="text-center font-serif text-2xl font-semibold leading-tight tracking-[-0.02em] text-paper">
            Comparte tu top de {top.year}
          </h2>

          {tops.length > 1 ? (
            <fieldset data-no-sheet-drag className="top-hoja-anios -mx-5 shrink-0 overflow-x-auto px-5 py-0.5">
              <legend className="sr-only">Año</legend>
              <div className="mx-auto flex w-max gap-2">
                {tops.map((one) => (
                  <label
                    key={one.year}
                    className={cn(
                      "top-hoja-anio vidrio press-scale inline-flex h-11 cursor-pointer items-center px-4 text-[15px] font-semibold tabular-nums",
                      one.year === top.year && "vidrio-elegido",
                    )}
                  >
                    <input
                      type="radio"
                      name={titleId}
                      value={one.year}
                      checked={one.year === top.year}
                      onChange={(event) => {
                        event.currentTarget.parentElement?.scrollIntoView({ block: "nearest", inline: "nearest" });
                        setChosen(one.year);
                        void load(one);
                      }}
                      className="sr-only"
                    />
                    {one.year}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          <div className={cn("top-hoja-imagen relative mx-auto shrink-0", (vista.status === "cargando" || vista.status === "lenta") && "shimmer")}>
            {imagen ? (
              // eslint-disable-next-line @next/next/no-img-element -- A blob already in memory: the same bytes that will be sent.
              <img key={imagen.url} src={imagen.url} alt={topAlt(top.year, top.names)} draggable={false} className="size-full object-cover" />
            ) : (
              <div className="flex size-full flex-col items-center justify-center gap-3 p-4 text-center">
                <p role="status" className="text-sm leading-5 text-paper">
                  {vista.status === "cargando"
                    ? "Preparando tu imagen…"
                    : vista.status === "lenta"
                      ? "Está tardando. Puedes esperar o copiar el enlace."
                      : vista.status === "sinred"
                        ? "No hay conexión. Revisa tu señal."
                        : "No se pudo preparar la imagen."}
                </p>
                {vista.status === "fallo" || vista.status === "sinred" ? retry : null}
              </div>
            )}
          </div>

          {vista.status === "lista" && vista.incompleta ? (
            <div role="status" className="flex items-center justify-center gap-3 text-sm text-paper">
              Algún póster no cargó. {retry}
            </div>
          ) : null}

          <div className="flex shrink-0 flex-col gap-2.5">
            <button
              type="button"
              disabled={!imagen}
              onClick={phone.share ? share : save}
              className={buttonClass({ size: "lg", className: "press-scale w-full" })}
            >
              {phone.share ? "Compartir imagen" : "Guardar imagen"}
            </button>
            <div className="flex gap-2.5">
              {/* On an iPhone the system's own sheet saves it to Photos. */}
              {phone.share && !phone.apple ? (
                <button type="button" disabled={!imagen} onClick={save} className={secondary}>
                  Guardar imagen
                </button>
              ) : null}
              <button type="button" onClick={() => void copyLink(new URL(top.path, window.location.origin).href)} className={secondary}>
                Copiar enlace
              </button>
            </div>
            <p className="text-center text-sm leading-5 text-[#c4cad1]">El enlace enseña lo mismo que la imagen.</p>
          </div>
        </div>
      </Sheet>
    </>
  );
};
