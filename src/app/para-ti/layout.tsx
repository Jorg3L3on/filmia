import type { ReactNode } from "react";
import "@/components/para-ti/para-ti.css";

/** Para ti's own styles load with the route, so the page and its loading screen share them (FIL-128). */
export default function ParaTiLayout({ children }: { children: ReactNode }) {
  return children;
}
