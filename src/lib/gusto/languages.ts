import { sql } from "drizzle-orm";
import { catalog, db, paraTiPool } from "@/db";
import { languageName } from "@/lib/watchlist-chips";

/** Languages the «Cine en otro idioma» picker offers: the ones Para ti's pools deal, most common first. */
export const loadPoolLanguages = async (limit = 14) => {
  const rows = await db
    .select({ code: catalog.originalLanguage, n: sql<number>`count(*)::int` })
    .from(paraTiPool)
    .innerJoin(catalog, sql`${catalog.id} = ${paraTiPool.catalogId}`)
    .where(sql`${catalog.originalLanguage} is not null`)
    .groupBy(catalog.originalLanguage)
    .orderBy(sql`count(*) desc`)
    .limit(limit);
  return rows.flatMap((row) =>
    row.code && /^[a-z]{2}$/.test(row.code) ? [{ code: row.code, label: capitalize(languageName(row.code)) }] : [],
  );
};

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
