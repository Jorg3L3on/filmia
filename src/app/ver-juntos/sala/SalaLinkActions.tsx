"use client";

import { useState } from "react";

/** FIL-I83-2 · «Copiar» and «Compartir…» for the room's link; sharing falls back to copying. */
export function SalaLinkActions({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const ok = await navigator.clipboard?.writeText(link).then(
      () => true,
      () => false,
    );
    setCopied(!!ok);
  };

  const share = async () => {
    if (typeof navigator.share === "function") {
      await navigator.share({ title: "Ver juntos en Filmia", text: "Desliza conmigo y veamos qué coincide.", url: link }).catch(() => undefined);
      return;
    }
    await copy();
  };

  return (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={copy} className="rounded-full border px-4 py-2.5 text-sm" data-sala="copiar">
        {copied ? "Copiado" : "Copiar"}
      </button>
      <button type="button" onClick={share} className="rounded-full border px-4 py-2.5 text-sm" data-sala="compartir">
        Compartir…
      </button>
    </div>
  );
}
