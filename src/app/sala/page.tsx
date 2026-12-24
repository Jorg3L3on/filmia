import type { Metadata } from "next";
import { SalaClave } from "@/components/juegos/sala/SalaClave";

export const metadata: Metadata = { title: "Entrar a una sala", robots: { index: false, follow: false } };

/** `/sala` (FIL-107, outside the session wall): the door for whoever writes the room's code by hand. */
export default function SalaPage() {
  return <SalaClave />;
}
