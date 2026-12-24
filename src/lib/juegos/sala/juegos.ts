import bolsa from "@/data/asi-le-pusieron.json";
import { peliDe, reparte, type FilaBolsa } from "@/lib/juegos/asi-le-pusieron/bolsa";
import { ASI_ID, asiLePusieron } from "@/lib/juegos/asi-le-pusieron/core";
import type { Juego } from "@/lib/juegos/sala/core";

/**
 * The games a room can play (FIL-107). One entry each: the pure module and how the content of a
 * partida is loaded. Server only: content files stay out of the phones' bundle. The components
 * of each game are in `src/components/juegos/sala/juegos.tsx`, under the same id.
 */
export const JUEGOS_DE_SALA: readonly Juego[] = [
  {
    id: ASI_ID,
    nombre: "Así le pusieron",
    linea: "Adivina e inventa cómo se llaman las películas en España.",
    minimo: 3,
    maximo: 8,
    modulo: asiLePusieron,
    contenido: async ({ seed, vistos }) => {
      const reparto = reparte((bolsa as unknown as FilaBolsa[]).map(peliDe), seed, vistos);
      if (!reparto) throw new Error("asi-le-pusieron: the pool is too small to deal a partida");
      return reparto;
    },
  },
];

export const juegoDeSala = (id: string | null | undefined) => JUEGOS_DE_SALA.find((juego) => juego.id === id);
