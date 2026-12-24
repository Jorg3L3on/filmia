import { writeFileSync } from "node:fs";
import { config as loadEnv } from "dotenv";

/**
 * FIL-107 · The pool of «Así le pusieron»: well-known films whose title in Spain really differs
 * from the Mexican one, from the free TMDB API.
 *
 *   npm run juegos:asi                       # writes src/data/asi-le-pusieron.json and prints the counts
 *   npm run juegos:asi -- --seco             # only counts; writes nothing
 *   npm run juegos:asi -- --paginas=60       # how deep to go in TMDB's most-voted films (20 a page; default 50)
 *   npm run juegos:asi -- --min-votos=2000   # leave out films fewer people voted for (default 1500)
 *   npm run juegos:asi -- --env=<path>       # another .env with TMDB_API_KEY
 *
 * It asks TMDB for the most-voted films, then once per film for its es-ES title, its Mexican
 * names and its posters (`src/lib/juegos/asi-le-pusieron/tmdb.ts` decides who gets in). It reads
 * and writes no database. Commit the file it writes: the game deals from it.
 */

const args = process.argv.slice(2);
const flag = (name: string) => args.find((arg) => arg.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const envPath = flag("env");
if (envPath) loadEnv({ path: envPath });
loadEnv({ path: ".env.local" });
loadEnv();

const SALIDA = "src/data/asi-le-pusieron.json";
const TMDB = "https://api.themoviedb.org/3";
const PAGINAS = Math.max(1, Math.min(500, Number(flag("paginas") ?? 50)));
const MIN_VOTOS = Math.max(0, Number(flag("min-votos") ?? 1500));
const A_LA_VEZ = 8;

const pide = async (path: string, params: Record<string, string>): Promise<unknown> => {
  const key = process.env.TMDB_API_KEY?.trim();
  if (!key) throw new Error("Falta TMDB_API_KEY en el entorno.");
  const url = new URL(`${TMDB}${path}`);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const headers: Record<string, string> = { Accept: "application/json" };
  // A v4 token goes in the header; a v3 key, in the address.
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;
  else url.searchParams.set("api_key", key);
  for (let intento = 0; ; intento += 1) {
    const respuesta = await fetch(url, { headers });
    if (respuesta.status === 429 && intento < 5) {
      await new Promise((listo) => setTimeout(listo, (Number(respuesta.headers.get("retry-after")) || 2) * 1000));
      continue;
    }
    if (respuesta.status === 404) return null;
    if (!respuesta.ok) throw new Error(`TMDB respondió ${respuesta.status} en ${path}`);
    return respuesta.json();
  }
};

const main = async () => {
  const { BOLSA_APPEND, BOLSA_IDIOMAS_DE_POSTER, esEsTitle, filaDeTmdb } = await import("../src/lib/juegos/asi-le-pusieron/tmdb");
  type Peli = Parameters<typeof filaDeTmdb>[0];

  const conocidas: { id: number; original_language?: string }[] = [];
  for (let pagina = 1; pagina <= PAGINAS; pagina += 1) {
    const datos = (await pide("/discover/movie", { language: "es-MX", sort_by: "vote_count.desc", include_adult: "false", "vote_count.gte": String(MIN_VOTOS), page: String(pagina) })) as { results?: { id: number; original_language?: string }[]; total_pages?: number } | null;
    conocidas.push(...(datos?.results ?? []));
    if (!datos?.results?.length || pagina >= (datos.total_pages ?? 0)) break;
  }

  const filas: NonNullable<ReturnType<typeof filaDeTmdb>>[] = [];
  let conTituloDeEspana = 0;
  for (let inicio = 0; inicio < conocidas.length; inicio += A_LA_VEZ) {
    const tanda = await Promise.all(
      conocidas.slice(inicio, inicio + A_LA_VEZ).map(
        (peli) =>
          pide(`/movie/${peli.id}`, {
            language: "es-MX",
            append_to_response: BOLSA_APPEND,
            include_image_language: [...new Set([...BOLSA_IDIOMAS_DE_POSTER, peli.original_language ?? "en"])].join(","),
          }) as Promise<Peli | null>,
      ),
    );
    for (const peli of tanda) {
      if (!peli) continue;
      if (esEsTitle(peli.translations)) conTituloDeEspana += 1;
      const fila = filaDeTmdb(peli);
      if (fila) filas.push(fila);
    }
  }
  filas.sort((a, b) => b[5] - a[5] || a[0] - b[0]);

  console.log(`Películas revisadas (las más votadas de TMDB, desde ${MIN_VOTOS} votos): ${conocidas.length}`);
  console.log(`Con título de España en TMDB: ${conTituloDeEspana}`);
  console.log(`Entran a la bolsa (título de España de verdad distinto y póster que no lo delata): ${filas.length}`);
  if (args.includes("--seco")) return;
  writeFileSync(SALIDA, `[\n${filas.map((fila) => `  ${JSON.stringify(fila)}`).join(",\n")}\n]\n`);
  console.log(`Escrito ${SALIDA}. Revisa el cambio y súbelo.`);
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
