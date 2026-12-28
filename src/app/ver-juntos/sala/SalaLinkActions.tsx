"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/Button";

/** How long the button says «Copiado» before it offers copying again. */
const COPIED_MS = 2_000;

/** FIL-I83-2 · «Copiar» and «Compartir…» for the room's link; sharing falls back to copying. */
export function SalaLinkActions({ link }: { link: string }) {
  const [copied, setCopied] = useState<"si" | "no" | null>(null);

  useEffect(() => {
    if (copied !== "si") return;
    const timer = window.setTimeout(() => setCopied(null), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied("si");
    } catch {
      setCopied("no");
    }
  };

  const share = async () => {
    if (typeof navigator.share === "function") {
      await navigator.share({ title: "Ver juntos en Filmia", text: "Desliza conmigo y veamos qué coincide.", url: link }).catch(() => undefined);
      return;
    }
    await copy();
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={copy} data-sala="copiar">
          <span aria-live="polite">{copied === "si" ? "Copiado" : "Copiar"}</span>
        </Button>
        <Button variant="secondary" onClick={share} data-sala="compartir">
          Compartir…
        </Button>
      </div>
      {copied === "no" ? (
        <p role="alert" className="text-sm text-paper">
          No se pudo copiar. Mantén el dedo sobre el enlace para copiarlo.
        </p>
      ) : null}
    </div>
  );
}
