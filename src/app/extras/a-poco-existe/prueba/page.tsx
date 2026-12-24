import { NavLabel } from "@/components/NavOriginTracker";
import { APocoExistePrueba } from "@/components/juegos/a-poco-existe/APocoExistePrueba";
import { PELICULAS_RARAS } from "@/lib/juegos/a-poco-existe/peliculas-raras";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "¿A poco existe? (prueba)" } as const;

/**
 * The trial of «¿A poco existe?» (FIL-106): the shared screen and every phone on one page, with the
 * game in the page's memory. It is not linked from Extras: the real game will open from the game
 * room, which calls the same functions and components.
 */
export default async function APocoExistePruebaPage() {
  await requireUserId();
  return (
    <>
      <NavLabel label="¿A poco existe? (prueba)" />
      <APocoExistePrueba films={PELICULAS_RARAS} />
    </>
  );
}
