import { and, eq } from "drizzle-orm";
import { catalog, db, titles } from "@/db";
import { parseOpenedFicha, recordFicha, type OpenedFichaInput } from "@/lib/history/fichas";
import { historyRoleLabel, isHistoryPersonRole, recordOpenedPersonFor } from "@/lib/history/people";
import { cleanName, cleanPath, validId } from "@/lib/history/person-input";
import { getTmdbPersonGender } from "@/lib/tmdb";

/** The person's own Title as a ficha (their ficha page knows only its id). */
const fichaOfTitle = async (userId: string, titleId: string): Promise<OpenedFichaInput | null> => {
  const [row] = await db
    .select({ kind: catalog.kind, tmdbId: catalog.tmdbId, name: catalog.name, posterPath: catalog.posterPath, year: catalog.year })
    .from(titles)
    .innerJoin(catalog, eq(titles.catalogId, catalog.id))
    .where(and(eq(titles.id, titleId), eq(titles.userId, userId)))
    .limit(1);
  return row ? parseOpenedFicha(row) : null;
};

/** «Abriste hace poco»: their own ficha (`titleId`) or the preview of a title outside their library. */
const recordFichaNote = async (userId: string, raw: Record<string, unknown>) => {
  const ficha = typeof raw.titleId === "string" ? await fichaOfTitle(userId, raw.titleId) : parseOpenedFicha(raw);
  if (ficha) {
    await recordFicha(userId, ficha);
  }
};

/**
 * «Personas que viste» (FIL-I81-3): someone's page, with the role it was opened as. The cast's
 * label (Actor / Actriz) comes from TMDB's gender.
 */
const recordPersonNote = async (userId: string, raw: Record<string, unknown>) => {
  const { tmdbPersonId, role } = raw;
  const name = cleanName(raw.name);
  if (!validId(tmdbPersonId) || !name || !isHistoryPersonRole(role)) {
    return;
  }
  const gender = role === "reparto" ? await getTmdbPersonGender(tmdbPersonId).catch(() => null) : null;
  await recordOpenedPersonFor(userId, {
    tmdbPersonId,
    name,
    profilePath: cleanPath(raw.profilePath),
    role,
    roleLabel: cleanName(raw.roleLabel) || historyRoleLabel(role, gender),
  });
};

const asRecord = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

/** Notes what the signed-in person opened. The note is untrusted; one that says nothing is ignored. */
export const recordOpenedNote = async (userId: string, note: unknown) => {
  const raw = asRecord(note);
  const ficha = asRecord(raw?.ficha);
  const person = asRecord(raw?.person);
  if (ficha) {
    await recordFichaNote(userId, ficha);
  } else if (person) {
    await recordPersonNote(userId, person);
  }
};
