import { FILMIA_SHELF_VISIBLE } from "@/lib/filmia-lists/core";
import { getPublishedFilmiaLists } from "@/lib/filmia-lists/store";

/**
 * FIL-IDEA45 · the «De Filmia» shelf under Quiero ver in Listas. Wired into the page but renders
 * nothing until plan step 2 turns `FILMIA_SHELF_VISIBLE` on and draws the cards. With no published
 * list it never shows.
 */
export const FilmiaShelf = async () => {
  if (!FILMIA_SHELF_VISIBLE) return null;
  const lists = await getPublishedFilmiaLists();
  if (lists.length === 0) return null;
  return <section data-filmia-shelf className="space-y-4" />;
};
