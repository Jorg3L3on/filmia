import bolsa from "@/data/asi-le-pusieron.json";
import { PELICULAS_RARAS } from "@/lib/juegos/a-poco-existe/peliculas-raras";
import { aPocoExisteSala, repartoDeSala } from "@/lib/juegos/a-poco-existe/sala";
import { peliDe, reparte, type FilaBolsa } from "@/lib/juegos/asi-le-pusieron/bolsa";
import { ASI_ID, asiLePusieron } from "@/lib/juegos/asi-le-pusieron/core";
import { hayPartida, MAYOR_SALA_ID, MAYOR_SALA_MAXIMO, MAYOR_SALA_MINIMO, MAYOR_SALA_SETUP, mayorEnSala, usadosDe } from "@/lib/juegos/grupo/sala";
import { buildGrupoDecks } from "@/lib/juegos/grupo/store";
import type { Juego } from "@/lib/juegos/sala/core";

/**
 * The games a room can play (FIL-107, FIL-121, FIL-124). One entry each: the pure module and how the content of a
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
  {
    // FIL-121: its own module speaks the game's names; `aPocoExisteSala` is the same game in the room's.
    id: aPocoExisteSala.id,
    nombre: aPocoExisteSala.nombre,
    linea: aPocoExisteSala.linea,
    minimo: aPocoExisteSala.minimo,
    maximo: aPocoExisteSala.maximo,
    modulo: aPocoExisteSala,
    contenido: async ({ seed, vistos }) => repartoDeSala(PELICULAS_RARAS, seed, vistos),
  },
  {
    id: MAYOR_SALA_ID,
    nombre: "Mayor o menor",
    linea: "¿Más o menos? Cada quien responde en su turno y decide si arriesga su bote.",
    minimo: MAYOR_SALA_MINIMO,
    maximo: MAYOR_SALA_MAXIMO,
    modulo: mayorEnSala,
    // The films the room already dealt wait their turn, as the group game does with its last partidas.
    contenido: async ({ seed, vistos }) => {
      const decks = await buildGrupoDecks({ ...MAYOR_SALA_SETUP, categories: [...MAYOR_SALA_SETUP.categories] }, String(seed), [{ id: "sala", films: [...vistos] }]);
      if (!hayPartida(decks)) throw new Error("mayor-o-menor: the catalog has no films to deal a partida");
      return { contenido: { decks }, usados: usadosDe(decks) };
    },
  },
];

export const juegoDeSala = (id: string | null | undefined) => JUEGOS_DE_SALA.find((juego) => juego.id === id);
