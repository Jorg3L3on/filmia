import Link from "next/link";
import { PortadaSala } from "@/components/juegos/sala/PortadaSala";
import { GRUPO_PATH } from "@/lib/juegos/grupo/core";
import { MAYOR_SALA_ID } from "@/lib/juegos/grupo/sala";

export const dynamic = "force-dynamic";

export const metadata = { title: "Mayor o menor en sala" } as const;

/**
 * Mayor o menor in a game room (FIL-124), with the rules of «El bote». The group game on a single
 * screen is next door, at `GRUPO_PATH`.
 */
export default function MayorEnSalaPage() {
  return (
    <PortadaSala
      juego={MAYOR_SALA_ID}
      tinte="grupo"
      titulo="Mayor o menor en sala"
      personas="de 2 a 8 personas"
      lema="Una pantalla para todos y un teléfono por persona: cada quien responde en el suyo cuando le toca."
      jugar={["Respondan por turnos", "A quien le toca responde «más» o «menos» en su teléfono, y decide si guarda su bote o lo arriesga. Si falla, el bote va de rebote."]}
    >
      <Link href={GRUPO_PATH} className="ex-enlace">
        Jugar en una sola pantalla
      </Link>
    </PortadaSala>
  );
}
