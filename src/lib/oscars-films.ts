import "server-only";

/**
 * Óscar nominations per film, server side (FIL-I72-1). Data: DLu/oscar_data (BSD-2-Clause), from the
 * Academy Awards Database; see `@/lib/oscars-core`. The JSON must never reach a client bundle,
 * hence `server-only`.
 */
import data from "@/data/oscars-by-film.json";
import { nominationsFor, type OscarFilmIndex } from "@/lib/oscars-core";

const INDEX = data as unknown as OscarFilmIndex;

/** `tt…` → nominations (wins included); 0 when it has none, null without an IMDb id. */
export const oscarNominationsFor = (imdbId: string | null | undefined): number | null => nominationsFor(INDEX, imdbId);
