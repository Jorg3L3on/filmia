"use client";

import { useEffect, useRef } from "react";
import { Ic } from "@/components/juegos/piezas/Ic";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import { shareText, type MayorLensId } from "@/lib/juegos/mayor/core";
import { showToast } from "@/lib/toast";
import { showActionError } from "@/lib/toast-alerts";

const isAbort = (error: unknown) => error instanceof DOMException && error.name === "AbortError";

/**
 * «Compartir» and «Copiar texto» (FIL-I52-4, FIL-I56-5, board M-3-diaria): the system share sheet with the text (game,
 * number, squares, a link to Extras) and the result image; without a share sheet the text goes to
 * the clipboard. Neither names a film. The image is fetched once the button is on screen, because
 * iOS only opens the sheet inside the tap's user activation.
 */
export const MayorShareButton = ({
  partidaId,
  day,
  lens,
  answers,
}: {
  partidaId: string;
  day: string;
  lens: MayorLensId;
  answers: boolean[];
}) => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<File | null>(null);
  const imagePath = `/extras/mayor-o-menor/diaria/imagen/${partidaId}`;

  useEffect(() => {
    const button = buttonRef.current;
    if (!button || typeof navigator.share !== "function" || typeof IntersectionObserver === "undefined") return;
    let cancelled = false;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      fetch(imagePath, { cache: "no-store" })
        .then((response) => (response.ok ? response.blob() : null))
        .then((blob) => {
          if (!cancelled && blob) fileRef.current = new File([blob], "mayor-o-menor.png", { type: blob.type || "image/png" });
        })
        .catch(() => {
          // The text alone is still worth sharing.
        });
    });
    observer.observe(button);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [imagePath]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast({ title: "Resultado copiado", description: "Pégalo donde quieras compartirlo." });
    } catch {
      showActionError({ title: "No se pudo copiar", description: "Tu navegador no dejó copiar el resultado." });
    }
  };

  const textOf = () => shareText({ day, lens, answers, url: new URL(JUEGOS_PATH, window.location.origin).href });

  const share = () => {
    const text = textOf();
    if (typeof navigator.share !== "function") {
      void copy(text);
      return;
    }
    const file = fileRef.current;
    const withFile = file && navigator.canShare?.({ files: [file] });
    navigator.share(withFile ? { title: "Mayor o menor", text, files: [file] } : { title: "Mayor o menor", text }).catch((error: unknown) => {
      if (!isAbort(error)) void copy(text);
    });
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={share}
        className="jg-cristal jg-press"
        data-mayor="compartir"
      >
        <Ic name="share" size={20} />
      Compartir
      </button>
      <button
        type="button"
        onClick={() => void copy(textOf())}
        className="jg-vidrio jg-redondo jg-press"
        aria-label="Copiar el resultado"
        data-mayor="copiar"
      >
        <Ic name="copia" size={20} />
      </button>
    </>
  );
};
