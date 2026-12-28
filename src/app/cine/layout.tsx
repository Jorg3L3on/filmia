import type { ReactNode } from "react";
import "@/components/cine/cine.css";
import "@/components/share/top/compartir-top.css";

/** Cine without magenta (FIL-100): inside these pages the cinema colour is Filmia's orange. */
export default function CineLayout({ children }: { children: ReactNode }) {
  return <div className="cine-sala">{children}</div>;
}
