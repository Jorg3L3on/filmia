import { PortadaSala } from "@/components/juegos/sala/PortadaSala";
import { ASI_ID } from "@/lib/juegos/asi-le-pusieron/core";

export const dynamic = "force-dynamic";

export const metadata = { title: "Así le pusieron" } as const;

/** «Así le pusieron» (FIL-107): the door of the game in Extras. */
export default function AsiLePusieronPage() {
  return (
    <PortadaSala
      juego={ASI_ID}
      tinte="asi-le-pusieron"
      titulo="Así le pusieron"
      personas="de 3 a 8 personas"
      lema="En España las películas se llaman de otro modo. A ver quién las reconoce, y quién inventa el título más creíble."
      jugar={["Adivinen e inventen", "Primero, reconocer la película por el título que le pusieron en España. Después, inventar ese título y hacer que los demás caigan."]}
    />
  );
}
