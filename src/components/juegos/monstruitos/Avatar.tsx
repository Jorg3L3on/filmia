import { CRITTER_COUNT, Elenco, Monstruito } from "@/components/juegos/monstruitos/Monstruito";
import { critterDe } from "@/components/juegos/monstruitos/quien";

/**
 * A person in the tables and lists of Extras (FIL-142): the same monstruito their duels show, in a
 * color of its own. The page draws `ElencoDe` once with the names it will show.
 */
export const AvatarDe = ({ nombre, yo = false }: { nombre: string; yo?: boolean }) => {
  const critter = yo ? 0 : critterDe(nombre);
  return <Monstruito critter={critter} seat={yo ? 0 : 1 + (critter % 7)} />;
};

/** The drawings of these people, and the person's own. */
export const ElencoDe = ({ nombres }: { nombres: readonly string[] }) => <Elenco critters={[0, ...nombres.map((nombre) => critterDe(nombre) % CRITTER_COUNT)]} />;
