import { readFileSync } from "node:fs";
import path from "node:path";

const assert = (condition: unknown, message: string) => {
  if (!condition) {
    throw new Error(message);
  }
};

const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

// FIL-I5-4 · Buscar polish, direction A «Fichas» (canvas https://claude.ai/artifact/2rSJnRDQ5tNQbNaZp396u8).
// FIL-I98 · the results became a wall of posters: `tile` is a result; `row` stays as the body the
// anchored menu lifts and a person's «Otros trabajos» use.
const row = read("src/components/tmdb-search/SearchResultRow.tsx");
const tile = read("src/components/tmdb-search/SearchPosterTile.tsx");
assert(tile.includes("buscar-poster") && tile.includes("font-serif"), "Results are poster tiles with a serif title");
assert(tile.includes("En Quiero ver") && tile.includes("Vista"), "Tiles say where the title already is");
assert(tile.includes("originalName"), "Tiles show the original title when the match is there");

const results = read("src/components/TmdbSearchResults.tsx");
assert(results.includes("WatchlistCountTicker") && results.includes("grid-cols-3") && results.includes("lg:grid-cols-6"), "Results count rolls; three posters a row on a phone, six on desktop");

const chips = read("src/components/tmdb-search/TmdbKindFilterChips.tsx");
assert(chips.includes("buscar-filtro") && chips.includes('"PERSON"') && chips.includes('"Persona"'), "Chips keep Persona and are clear glass, the chosen one white");

const add = read("src/components/TmdbSearchAdd.tsx");
assert(add.includes("BuscarStart") && add.includes("useSearchRecents"), "Buscar opens on the start screen (Recientes + directors)");
// FIL-I21-8: the start rows («Directores de tus favoritas», «Llegó a tu plataforma») always show when they have data; the empty card only without any.
const start = read("src/components/tmdb-search/BuscarStart.tsx");
assert(start.includes("recents.length === 0 && directors.length === 0 && arrivals.length === 0") && start.includes("<FavoriteDirectors directors={directors}") && start.includes("<PlatformArrivalsRow arrivals={arrivals}") && start.includes("Llegó a tu plataforma"), "Buscar start: both rows as start rows, empty card only when nothing");
assert(add.includes("arrivals={startArrivals}") && read("src/app/buscar/page.tsx").includes("getStartArrivals(userId)") && read("src/lib/buscar-start.ts").includes("loadUserPlatformArrivals"), "Buscar page loads the platform arrivals for the start screen");
assert(add.includes("DockSearchField") || read("src/components/BottomNav.tsx").includes("DockSearchField") || add.includes("dockSearch"), "FIL-I3's dock field is still wired");
const shortcuts = read("src/components/tmdb-search/SearchShortcuts.tsx");
assert(
  add.includes("handlePinTonight") && shortcuts.includes("canOfferTonightPin"),
  "FIL-I3's «Ver esta noche» lives on in the held row's menu",
);

// FIL-I8 · Buscar without the sheet (canvas https://claude.ai/artifact/Kqz6rhKQLiXDgFH2qd6Fg2).
assert(!add.includes("SearchPreviewSheet"), "Buscar no longer opens the preview sheet");
assert(tile.includes("<Link") && tile.includes("prefetch={false}"), "A result is a link to its ficha, never prefetched (no Catalog upserts on scroll)");
const hold = read("src/components/tmdb-search/useHoldMenu.ts");
assert(tile.includes("useHoldMenu(") && hold.includes("useLongPress") && hold.includes("onContextMenu"), "Holding (or right-clicking) a row opens the shortcuts");
assert(add.includes("previewFichaHref") && add.includes("ownedFichaHref"), "Rows go to your ficha or the TMDB preview, keeping Diario mode");
const hook = read("src/components/tmdb-search/useTmdbSearchAdd.ts");
// FIL-149: with the old history state Next put the first address back after a save, and the search was gone.
assert(hook.includes('window.history.replaceState(null, "", href)'), "The search's address is Next's own: it survives a save and «atrás»");
assert(read("src/components/tmdb-search/useTmdbDiscoverSearch.ts").includes("if (!value.error)"), "A failed search is never kept: «Reintentar» asks again");
assert(!hook.includes("handleOpen"), "Opening a ficha never creates a Title (the old FICHA button did)");
assert(read("src/components/tmdb-search/SearchRowMenu.tsx").includes("createPortal"), "Mantener A: the menu is anchored over a blurred list");

// FIL-I8-4 · row A «Línea de datos»: IMDb · premio · plataforma from the shared Catalog.
assert(tile.includes("SearchFactsBlock") && tile.includes("ImdbBadge") && tile.includes("LaurelIcon") && tile.includes("searchPlatformOf"), "Results show IMDb, the award and the platform");
const facts = read("src/app/actions/search-facts.ts");
assert(
  facts.includes("pickEnrichmentCandidates") && facts.includes("takeEnrichBudget") && facts.includes("scheduleAfterResponse"),
  "Unknown films are enriched after the response, capped per search and per user",
);

const page = read("src/app/buscar/page.tsx");
assert(page.includes("getFavoriteDirectors") && page.includes("loadPersonView"), "Page loads start directors and keeps the person view");

const css = read("src/app/globals.css");
const reduced = css.slice(css.indexOf(".buscar-shiny {"));
assert(/prefers-reduced-motion: reduce\)\s*\{\s*\.buscar-shiny/.test(reduced), "Reduced motion stops the shiny text");
assert(/prefers-reduced-motion: reduce\)\s*\{\s*\.buscar-entra,\s*\.buscar-vistazo\s*\{\s*animation: none/.test(css), "Reduced motion: the wall and the peek sheet appear in place");
assert(/\.search-menu-panel\s*\{\s*animation: none/.test(reduced), "Reduced motion keeps the held-row menu still");
assert(
  (read("src/components/tmdb-search/SearchRowMenu.tsx").match(/search-menu fixed inset-0 z-\[80\] select-none/g) ?? []).length === 2 &&
    read("src/components/tmdb-search/SearchRowMenu.tsx").includes("pressedInsideRef"),
  "The hold that opens the menu selects nothing on iPhone and presses nothing when the finger lifts (FIL-149)",
);
assert(read("docs/motion.md").includes("buscar-filtro") && read("docs/motion.md").includes("buscar-vistazo"), "docs/motion.md documents the Buscar wall");

// FIL-I22 · Buscar pulido (canvas https://claude.ai/artifact/FmK4trqhXrqydNESCz71aT).
const menu = read("src/components/tmdb-search/SearchRowMenu.tsx");
assert(menu.includes("scrimPointerRef") && menu.includes('via === "touch"'), "FIL-I22-1: the scrim ignores the opening hold's click; touch skips the focus ring");
assert(row.includes("data-search-facts") && row.includes("FactsRow"), "FIL-I22-2: the data line is two lines (IMDb · afinidad / premio · plataforma)");
assert(add.includes("DiaryBand") && tile.includes("data-search-log") && tile.includes("Registrada · "), "FIL-I22-3: Diario band + check per result");
assert(results.includes("Cargar 20 más") && read("src/lib/tmdb.ts").includes("searchTmdbMultiPage") && read("src/components/tmdb-search/useSearchFacts.ts").includes("RETRY_DELAYS_MS = [2500]"), "FIL-I22-4: TMDB pages, «Cargar 20 más», one facts retry");
assert(read("src/lib/person-filmography.ts").includes("isRealDirectorFor") && results.includes("Buscar personas") && tile.includes("Esta noche"), "FIL-I22-5: real director, empty state that keeps searching, pinned result");
assert(read("src/components/BottomNav.tsx").includes("search-back") && read("src/lib/dock-search.ts").includes("setBack"), "FIL-I22-6: the dock's disc is the one «atrás» over a search");
assert(read("src/components/PageSkeletons.tsx").includes('"hidden h-12 rounded-xl sm:block"'), "FIL-I22-7: no ghost field in the search skeleton on phones");
assert(read("src/components/DockSearchField.tsx").includes("disabled={disabled}") && read("src/components/TmdbSearchUnavailable.tsx").includes("DockSearchDisabled"), "FIL-I22-7: TMDB off disables the dock field");

// FIL-I98 · Buscar: muro de pósters (canvas https://claude.ai/artifact/NsnCtu3B3zhGkRwBKesKAg).
assert(!tile.includes("onAdd") && !/<button[^>]*>\s*\+/.test(tile), "A wall tile has no «+»: a tap opens the ficha");
assert(results.includes("SearchBestResult") && results.includes("pickClearWinner"), "A clear winner opens the wall as the «Mejor resultado» card");
const best = read("src/components/tmdb-search/SearchBestResult.tsx");
assert(best.includes('onAdd?.(result, "watchlist")') && best.includes('onAdd?.(result, "watched")') && best.includes("SearchFactsBlock"), "The card saves without opening the ficha and shows the title's data");
assert(results.includes("data-search-mine") && results.includes("minePlatform != null"), "«Mis plataformas» keeps only what streams on yours");
assert(results.includes("SearchPeopleRow") && results.includes("useSearchPeopleRow") && add.includes("onOpenPerson={openFound}"), "«Todos» shows the people of that name after the titles");
assert(menu.includes("buscar-vistazo") && menu.includes("SearchFactsBlock") && add.includes("peekQuery="), "Holding a poster opens the peek sheet with the title's data");
assert(facts.includes("providers: true, everyone: true") && read("src/components/tmdb-search/useSearchFacts.ts").includes("chunked: true") && add.includes("useWallFacts"), "Every result is asked about, MX availability included");

console.log("✓ Buscar · muro de pósters: mejor resultado, plataforma en cada póster, chips de vidrio, conteo, inicio (Recientes + directores) · tocar = ficha, mantener = vistazo");
