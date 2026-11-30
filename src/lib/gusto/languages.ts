import { sql } from "drizzle-orm";
import { catalog, db } from "@/db";
import { languageName } from "@/lib/watchlist-chips";

/** Languages the «Cine en otro idioma» picker offers: the catalog's, most common first (FIL-I65-6: Para ti reads the whole catalog). */
export const loadPoolLanguages = async (limit = 14) => {
  const rows = await db
    .select({ code: catalog.originalLanguage, n: sql<number>`count(*)::int` })
    .from(catalog)
    .where(sql`${catalog.originalLanguage} is not null and ${catalog.posterPath} is not null`)
    .groupBy(catalog.originalLanguage)
    .orderBy(sql`count(*) desc`)
    .limit(limit);
  return rows.flatMap((row) =>
    row.code && /^[a-z]{2}$/.test(row.code) ? [{ code: row.code, label: capitalize(languageName(row.code)) }] : [],
  );
};

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
