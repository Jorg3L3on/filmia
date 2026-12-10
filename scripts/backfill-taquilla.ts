import { config as loadEnv } from "dotenv";
import { and, eq, gte, isNotNull, isNull } from "drizzle-orm";

loadEnv({ path: ".env.local" });
loadEnv();

import { db, catalog } from "../src/db/index";
import { MAYOR_MIN_VOTES } from "../src/lib/juegos/mayor/core";
import { runPool } from "../src/lib/run-pool";
import { getTmdbMovieRevenue, isTmdbConfigured } from "../src/lib/tmdb";

/**
 * Mayor o menor en grupo, «Taquilla» (FIL-I70-1): fill `Catalog.revenueUsd` from TMDB for the
 * movies the game can draw (a poster and at least MAYOR_MIN_VOTES IMDb votes). One light TMDB
 * call per movie; TMDB has no daily quota. Idempotent: only rows still without a value, unless
 * `--force`. `--dry-run` reports without writing. New rows get the value from enrichment.
 */

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL no está definida.");
}

const force = process.argv.includes("--force");
const dryRun = process.argv.includes("--dry-run");
const CONCURRENCY = 6;

const run = async () => {
  if (!isTmdbConfigured()) {
    throw new Error("TMDB_API_KEY no está configurada.");
  }
  const rows = await db
    .select({ id: catalog.id, tmdbId: catalog.tmdbId, name: catalog.name })
    .from(catalog)
    .where(
      and(
        eq(catalog.kind, "MOVIE"),
        isNotNull(catalog.posterPath),
        gte(catalog.imdbVotes, MAYOR_MIN_VOTES),
        force ? undefined : isNull(catalog.revenueUsd),
      ),
    );
  console.log(`${rows.length} películas por revisar${dryRun ? " (sin escribir)" : ""}.`);

  let filled = 0;
  let unknown = 0;
  let failed = 0;
  let done = 0;
  await runPool(rows, CONCURRENCY, async (row) => {
    try {
      const revenue = await getTmdbMovieRevenue(row.tmdbId);
      if (revenue == null) {
        unknown += 1;
      } else {
        filled += 1;
        if (!dryRun) await db.update(catalog).set({ revenueUsd: revenue }).where(eq(catalog.id, row.id));
      }
    } catch (error) {
      failed += 1;
      console.warn(`  ${row.name}: ${error instanceof Error ? error.message : String(error)}`);
    }
    done += 1;
    if (done % 250 === 0) console.log(`  ${done}/${rows.length}`);
  });
  console.log(`Listo: ${filled} con taquilla, ${unknown} sin dato en TMDB, ${failed} con error.`);
};

run()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
