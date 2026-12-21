import type { ReactNode } from "react";
import { BackButton } from "@/components/BackButton";

/**
 * Atrás and the trailing slot (Compartir) are glass discs floating over the
 * ficha's photo, over a progressive blur on a phone; on desktop they sit in
 * the flow above the hero.
 */
export const FichaTopBar = ({ trailing }: { trailing?: ReactNode } = {}) => (
  <div className={trailing ? "ficha-topbar has-trail" : "ficha-topbar"}>
    <div className="ficha-topbar-blur" aria-hidden="true" />
    <BackButton compact />
    {trailing}
  </div>
);
