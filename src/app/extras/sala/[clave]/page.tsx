import { redirect } from "next/navigation";
import { NavLabel } from "@/components/NavOriginTracker";
import { SalaPantallaLoader } from "@/components/juegos/sala/SalaLoader";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import { limpiaClave } from "@/lib/juegos/sala/core";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Sala de juegos" } as const;

/**
 * The screen everybody looks at in a game room (FIL-107): the TV, a laptop or a tablet of whoever
 * opened it. The game owns the whole viewport, as Mayor o menor en grupo does.
 */
export default async function SalaPantallaPage({ params }: { params: Promise<{ clave: string }> }) {
  await requireUserId();
  const { clave } = await params;
  const limpia = limpiaClave(clave);
  if (!limpia) redirect(JUEGOS_PATH);
  return (
    <>
      <NavLabel label="Sala de juegos" />
      <SalaPantallaLoader clave={limpia} />
    </>
  );
}
