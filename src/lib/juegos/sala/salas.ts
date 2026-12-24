import { JUEGOS_DE_SALA } from "@/lib/juegos/sala/juegos";
import { creaSalas } from "@/lib/juegos/sala/store";

/** The app's game rooms (FIL-107): the store, with the games of the registry. */
export const salas = creaSalas(JUEGOS_DE_SALA);
