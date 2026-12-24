import type { ReactNode } from "react";

/** Cine without magenta (FIL-100): inside these pages the cinema colour is Filmia's orange. */
export default function CineLayout({ children }: { children: ReactNode }) {
  return <div className="cine-sala">{children}</div>;
}
