/**
 * Revisa la lista de «¿A poco existe?» contra TMDB con el cliente de la app (`getTmdbDetails`):
 * que cada id exista, que el título sea uno de los nombres que TMDB da para México y que el año
 * coincida. No toca la base de datos. Necesita TMDB_API_KEY en el entorno.
 *
 *   npx tsx src/lib/juegos/a-poco-existe/revisar-peliculas.ts
 *
 * Sale con código 1 si alguna no cuadra, y dice cuál y por qué.
 */
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local" });
loadEnv();

import { getTmdbDetails, isTmdbConfigured } from "../../tmdb";
import { PELICULAS_RARAS } from "./peliculas-raras";

const PAUSE_MS = 120;

const plain = (text: string) =>
  text.toLocaleLowerCase("es").replace(/\s+/g, " ").trim();

const main = async () => {
  if (!isTmdbConfigured()) {
    console.error("Falta TMDB_API_KEY: no se revisó nada.");
    process.exit(2);
  }
  const off: string[] = [];
  for (const film of PELICULAS_RARAS) {
    try {
      const details = await getTmdbDetails(film.tmdbId, "MOVIE");
      const names = [details.name, ...details.alternateNames].map(plain);
      if (!names.includes(plain(film.title))) {
        off.push(
          `${film.tmdbId} «${film.title}»: TMDB la llama «${details.name}»`,
        );
      }
      if (details.year !== film.year) {
        off.push(
          `${film.tmdbId} «${film.title}»: año ${film.year}, TMDB dice ${details.year ?? "nada"}`,
        );
      }
    } catch (error) {
      off.push(
        `${film.tmdbId} «${film.title}»: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
  console.log(
    `${PELICULAS_RARAS.length} películas revisadas, ${off.length} con diferencias.`,
  );
  for (const line of off) console.log(`  ${line}`);
  process.exit(off.length > 0 ? 1 : 0);
};

void main();
