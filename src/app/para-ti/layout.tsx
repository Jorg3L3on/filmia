import type { ReactNode } from "react";
import "@/components/para-ti/para-ti.css";
import "@/components/para-ti/filas/filas.css";

/** Para ti's own styles load with the route, so the pages and their loading screens share them (FIL-128). */
export default function ParaTiLayout({ children }: { children: ReactNode }) {
  return children;
}
