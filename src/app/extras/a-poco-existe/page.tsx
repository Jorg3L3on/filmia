import { PortadaSala } from "@/components/juegos/sala/PortadaSala";
import { APE_GAME_ID } from "@/lib/juegos/a-poco-existe/core";

export const dynamic = "force-dynamic";

export const metadata = { title: "¿A poco existe?" } as const;

/** «¿A poco existe?» (FIL-121): the door of the game in Extras. */
export default function APocoExistePage() {
  return (
    <PortadaSala
      juego={APE_GAME_ID}
      tinte="a-poco-existe"
      titulo="¿A poco existe?"
      personas="de 3 a 8 personas"
      lema="Sale una película con su trama. ¿Existe de verdad, o la inventó alguien de aquí? Un punto por atinarle, y uno por cada persona que se crea las tuyas."
      jugar={["Inventen y adivinen", "Cada quien inventa dos películas. Luego salen revueltas con películas de verdad que suenan a invento, y todos votan cuál existe."]}
    />
  );
}
