import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SalaTelefonoLoader } from "@/components/juegos/sala/SalaLoader";
import { limpiaClave } from "@/lib/juegos/sala/core";

export const metadata: Metadata = { title: "Sala de juegos", robots: { index: false, follow: false } };

/**
 * `/sala/[clave]` (FIL-107, outside the session wall): one person's phone in a game room. Nobody
 * needs an account: the code gets them to the door and a name gets them in.
 */
export default async function SalaTelefonoPage({ params }: { params: Promise<{ clave: string }> }) {
  const { clave } = await params;
  const limpia = limpiaClave(clave);
  if (!limpia) redirect("/sala");
  if (limpia !== clave) redirect(`/sala/${limpia}`);
  return <SalaTelefonoLoader clave={limpia} />;
}
