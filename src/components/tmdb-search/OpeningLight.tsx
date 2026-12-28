"use client";

import { useLinkStatus } from "next/link";

/**
 * The ficha is on its way (FIL-149): a small ring of light over the tapped poster. It waits a
 * moment, so a ficha that opens at once never flashes it. Lives inside the poster's `<Link>`.
 */
export const OpeningLight = () => {
  const { pending } = useLinkStatus();
  return (
    <span className="buscar-abriendo" data-on={pending || undefined}>
      <span aria-hidden="true" className="buscar-abriendo-aro" />
      {pending ? <span className="sr-only">Abriendo…</span> : null}
    </span>
  );
};
