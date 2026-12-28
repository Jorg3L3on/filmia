# Filmia motion (Fase 2 / Artist lock)

Canonical tokens live in `src/app/globals.css` (`:root` + comment block).

## Durations

| Token | ms | Use |
| --- | ---: | --- |
| `--duration-press` | 160 | press-scale |
| `--duration-tab` | 200 | `.tab-transition` (bottom nav, toggles) |
| `--duration-hover` | 220 | `.card-physics` hover |
| `--duration-enter` / `--duration-toast` | 280 | fade-up, toast in/out. Reduced motion: a 120 ms fade, no travel and no blur |
| `--duration-morph` | 380 | SharedPoster ViewTransition `poster-{id}` |
| `--duration-stagger` / `--duration-pop` | 420 | `.stagger-in`, `.spring-pop` |
| `--duration-sheet` | 480 | `.sheet-rise` sheet open |

## Curves

- **`--ease-out`** — sheets, toasts, tabs, stagger, morph (no overshoot). A cancelled toast swipe springs back with `--spring`; that is the only toast use of the spring.
- **`--spring`** — **only** press / spring-pop / spring-fill (chips, log, rating feedback).

Sheets open with `.sheet-rise` (translateY + ease-out). **Never** `.spring-pop` for sheet open.

## Tarjetas: hover + press

| Piece | Token | Notes |
| --- | --- | --- |
| Hover `.card-physics:hover` | `--duration-hover` · `--ease-out` | Lift −3 px, scale 1.02, brightness 1.06. **Only under `@media (hover: hover)`**: on touch `:hover` sticks after a tap and stacked with the press (1.02 → 0.96 → 1.02). |
| Press `.press-scale:active` | `--duration-press` · `--spring` | Scale 0.96. The only transform feedback a tap gets on touch. |
| Both `.card-physics.press-scale` | press for `transform`, hover for shadow/filter | One element owns the transform; never nest a second scaling wrapper (ListCard, PosterTile, rails). |

## Esta noche (Hoy)

| Piece | Token | Notes |
| --- | --- | --- |
| Talón `.ticket-stub` | `--duration-press` · `--spring` (arm) | Drag down; perforation arms at 60 px (haptic), tears with `stub-tear` 420 ms ease-out. Tap = same result. |
| Sello `.visto-stamp` | `--duration-pop` · `--spring` | 1.6 → 0.96 → 1, −12°, after «Guardar». |
| Vuelo `.fly-poster` → `.nav-receive` | 620 ms ease-out · 900 ms spring pulse | Poster clone flies into the Perfil tab (Web Animations); reduced motion = pulse only. |
| Reparto `.deck-deal` | `--duration-stagger` · `--spring` · 50 ms/card | On mount and on lens change (`--deal-i` per card). |
| Razón / título `.tonight-title-in` | `--duration-enter` · `--ease-out` | Reuses `genre-coverflow-title-in` (blur-in). |
| Sala quieta `.diario-que-ver-deck[data-still]` | 12 s after the last touch (`useDeckStillness`) | Pauses the atmosphere breaths (grade, haze, grain, flicker) and the hero `coverflow-idle-breath` in place. They run on blended, full-viewport layers; left breathing they keep the GPU busy and heat the phone. Touch, key or hero change resumes. |
| Entre películas: asentado | `COVERFLOW_SPRING_OMEGA` 20 rad/s, critically damped (`stepCoverflowSpring`) | Tap, arrow, release and wheel settle on a spring by elapsed time: eases in, no overshoot, rests below half a pixel in ~0.43 s (26 frames at 60 Hz, no more than the old lerp), the same at 60 and 120 Hz. A fling's coast is scaled by frame time too and hands its leftover speed to the spring. `paintCoverflowCard` writes only what changed and moves side-card blur in 0.5 px steps. Reduced motion: jumps. |
| Entre películas: luz de la sala | 600 ms · `--ease-out` (CSS transition, compositor) | Two grade slots: html / shell `::before` + `::after`, `.que-ver-slot-a` / `-b` around grade, haze, floor and the hero glow. `useAmbientGrade` writes the new color into the hidden slot once and flips `html[data-que-ver-slot]`; the slots crossfade on opacity, so the blended washes are never repainted while it fades. Same curve both ways (they sum to one light). The hidden slot ends `visibility: hidden` with its breaths paused. `--que-ver-glow` (titles, chips, rail halo) switches at once. Reduced motion: instant. |
| Entre películas: qué sigue al héroe | — | Light, ghost and footer follow the engine's `restingIndex` (tap, key, release, rail; a fling names its landing card on release), never each card a drag passes: during a swipe only the cards move. |
| Entre películas: pie `DeckFooterSwap` | in `--duration-enter` · out `--duration-exit` · `--ease-out` | The old footer fades out over the new one (opacity + 3 px rise only, inert, absolutely placed). Reduced motion: no fade, old one hidden. |
| Entre películas: fantasma | `--duration-morph` · `--ease-out` | The next poster's ghost crossfades: the old layer fades out while the new one fades in once loaded. At most one layer leaving. |
| Salto largo del riel (`jumpTo` > 3 cartas) | out 110 ms ease-in · in 240 ms `--ease-out` (WAAPI) | Cards fade out, cut to 1.2 cards short of the target on the side we came from, glide in while fading back. The rail and the footer are on the target from the start (no flick back to the previous lens). Grabbing mid-jump lands straight on the target. Reduced motion and lite: plain cut. |
| Sala lite `html[data-que-ver-lite]` | after 2 slow windows (`lib/deck-lite`) | A phone that can't hold the frame rate (median motion frame > 26 ms over two windows of 24, after a 2.5 s warm-up) or reports ≤ 2 GB / ≤ 2 cores goes lite for the session: no breaths, no ghost, no side-card blur, far jumps cut. The light and the crossfades stay. A hot iPhone that throttles trips it too. |
| Lavados de la sala (FIL-14) | static | html / shell grade, haze and floor have no `filter: blur`: their radial gradients are pre-smoothed, fitted by least squares to the old blur(64/48/16px) at 390×844 (mean difference under 2/255 on real posters). Same light in normal and lite sala; the only blur left in the sala is the light leak and the ghost poster. |

## Quiero ver (La cartelera)

| Piece | Token | Notes |
| --- | --- | --- |
| Fichas `.stagger-in` | `--duration-stagger` · 50 ms/row (cap 12) | Entry of the list, same as every grid. |
| Abrir ficha `.ficha-detail` | 420 ms · `--spring` | `grid-template-rows: 0fr → 1fr`. The one sanctioned spring outside press/pop: it answers a direct tap. Poster 64 → 84 px and title 15 → 23 px ride the same spring; the backdrop `.ficha-backdrop` fades in with `--ease-out` and settles from scale 1.06 over 1.2 s. |
| Subir al abrir (FIL-I24-2) | native smooth scroll, alongside the 420 ms unfold | The row measures its unfolded height with transitions off (rewound to the folded values and released, FLIP-style) and `window.scrollBy` moves the page just enough for the row to end 12 px above the dock, never pushing its head under the header. A row that fits does not move the page; closing never scrolls; reduced motion jumps. |
| Acciones pegadas `.ficha-actions-sticky` | static | Under 1024 px the open row's action row is `position: sticky; bottom: dock + 12 px` with a veil behind it, so on a short screen (375×667) the buttons stay above the dock while the row is in view. The row and the detail wrapper clip with `overflow: clip` (not `hidden`) so the sticky still follows the viewport. |
| Detalle `.ficha-detail-in` | `--duration-enter` · `--ease-out` · 120 ms delay | Opacity + blur(6px) + 6 px rise, fill-mode `backwards`. |
| Swipe `.ficha-sheet` | `--duration-hover` · `--ease-out` (spring back) | Axis locks after 8 px; arms at 60 px (haptic 12 ms, label pops with `spring-pop`), stops at 96, so the label is an icon over two short words. Neutral glass under the row, no green or amber; with reduced motion the row still follows the finger. Right = «Vi esto», left = «Ahora no». Swipe and long-press share the pointer through `composeHandlers` (FIL-I24-1): spreading both hooks' handlers onto the sheet left only the long-press listening. |
| Pista del swipe `.ficha-swipe-hint` | 620 ms · `--ease-out` · 1.2 s after arrival | Once a day (localStorage) the first folded row slides 24 px right, holds, and returns in 280 ms with «Vi esto» showing under it. Transform only; not with reduced motion, not on an open or stamped row, not on desktop. |
| Sello `.visto-stamp.is-row` | `--duration-pop` · `--spring` | Same stamp as Hoy at row size; 520 ms later the poster flies to Perfil (`.fly-poster`). |
| Conteo `.num-ticker-col` | `--duration-morph` · `--ease-out` | Digits roll when a chip changes the count. |
| Riel A (FIL-I24-3) | static | One native-scrolling row; chips 36 px / 44 touch; while it overflows to the right a 48 px mask fades the end and a «›» disc scrolls 200 px (smooth). No JS on the scroll itself. |
| Carta de cierre (FIL-I24-7) | — | «Arriba» is a native smooth scroll to 0 (instant with reduced motion). |
| Título condensado `.cartelera-condensed-title` | `--duration-tab` · `--ease-out` | Appears in the sticky bar once the H1 scrolls away (IntersectionObserver). |
| Menú / nota / género | `.sheet-rise` | Bottom sheets, never spring. |

## Bienvenida (first run)

| Piece | Token | Notes |
| --- | --- | --- |
| Pasos `.bienvenida-forward` / `.bienvenida-back` | 320 ms · `--ease-out` | React `<ViewTransition key={step}>` + `addTransitionType` inside `startTransition`; reuses the diary `slide-*` keyframes. Strip + action bar anchored (`.bienvenida-chrome`). |
| Agujeros `.film-hole.is-current` | `--duration-pop` · `--spring` | Sprocket pops when the step changes (direct consequence of the tap). |
| Check `.year-check` (vista, guardada) · estrella `.year-crown` (favorita) | `--duration-pop` · `--spring` | Tap feedback on poster tiles: white glass, never gold (FIL-144). |
| Fondo `.bienvenida-glow` / `.bienvenida-poster-wash` | 9 s breath · 1.2 s wash-in · `--ease-out` | Sampled `--que-ver-glow` from the favorite poster. |
| Tambor `.hour-tick` / luna `.bedtime-moon` | `--duration-tab` / `--duration-morph` · `--ease-out` | Scroll-snap drum; moon rises with `--elev`. |
| Payoff `.payoff-card-in` | `--duration-stagger` · `--ease-out` | Same blur-in as `genre-coverflow-title-in`. |

## Perfil

Direction A «Marquesina» (FIL-I5-3, canvas https://claude.ai/artifact/2rSJnRDQ5tNQbNaZp396u8).

| Piece | Token | Notes |
| --- | --- | --- |
| Nombre `.perfil-name-in` | `--duration-enter` · `--ease-out` | Reuses `genre-coverflow-title-in` (blur-in, magicui Blur Fade). |
| Luz `.perfil-glow` / `.perfil-poster-wash` | 9 s breath · 1.2 s wash-in · `--ease-out` | Accent glow + the last Diario poster blurred behind the name; `.perfil-light` masks the edges. |
| Filas → hoja (hora, Nombre, Correo, Contraseña) | `.sheet-rise` · `--duration-sheet` | beui Bottom Sheet; designspells «Smooth sheet transitions in Sudoku a Day». Hover/press tint on rows: `--duration-hover` · `--ease-out`. |
| Hora de dormir (hoja) | `.hour-tick` / `.bedtime-moon` | `BedtimeDial`, the Bienvenida drum (beui Wheel Picker); `data-no-sheet-drag` so the drum scrolls instead of closing the sheet. |
| Campo con foco `.profile-sheet input` | `--duration-tab` · `--ease-out` | Ring grows out from the border (easyui LockInput); invalid fields turn `danger-well`. |
| Error | 320 ms · `--spring` (WAAPI) | One shake per failed attempt (beui Input). Typed values survive (fields are controlled). Skipped with reduced motion. |
| Guardar → toast | `press-scale` · `--duration-toast` | «Nombre guardado» / «Correo guardado» / «Contraseña actualizada» on the cristal toast; the sheet closes on success. With the sheet open the toast moves to the top. |
| Plataformas | `press-scale` · `--duration-hover` | Yours first (order fixed at mount), folded to 6; «Ver las 14» unfolds. |
| Salir | `press-scale` · `--duration-hover` | Danger tokens, exit icon nudges 2 px on hover (beui Animated CTA «slide»); «Saliendo…» with a spinner. |

## Buscar

| Piece | Token | Notes |
| --- | --- | --- |
| Dock → campo (móvil, /buscar) | `--duration-morph` (380 ms) · `--ease-out` | React `<ViewTransition name="dock-shell" \| "dock-search" share="morph">`: the four tabs fold into the left disc (the tab you came from) and the center disc stretches into the glass field; the left disc does the reverse. Only the dock's own taps carry the `dock-search` transition type (`<Link transitionTypes>`), so tab-to-tab, browser back and other routes into Buscar swap without a morph and the sliding pill keeps its own motion. Reduced motion: 200 ms crossfade, no travel or scale. |
| Campo `.dock-field` | `--duration-tab` · `--ease-out` | Focus ring grows (white border + 3 px halo of light). 16 px input (no iOS zoom); ✕ clears and keeps focus. On /buscar the field is docked at the top, under the 3 rem header, where people expect a search box, so the keyboard never covers it (the old bottom dock rode `visualViewport`). |
| Disco del dock `.dock-search` | `--duration-tab` · `--ease-out` (luz) · `--duration-press` · `--spring` (press) | Center glass disc → /buscar (replaced the «+» menu). On /buscar it lights with the accent aura (`aria-current="page"`) while `.dock-indicator` fades out; elsewhere it is plain glass. Reduced motion: color/opacity only, no scale. |
| Muro `.buscar-entra` (FIL-I98) | `--duration-pop` · `--ease-out` · 40 ms/póster, 12 max | `SearchPosterTile`: three posters a row; each rises 8 px with scale 0.98 → 1, and a page loaded later deals again from its first. The «Mejor resultado» card and the «Personas» faces enter the same way. Reduced motion: in place. |
| Persona `.person-card-in` | `--duration-stagger` · `--ease-out` | Person card (photo, name, role line) and the «Ver filmografía» suggestion blur in with `genre-coverflow-title-in`; the filmography rows use `.stagger-in`. Reduced motion: no animation. |
| Estado del título | — | Under each poster, at the right of «año · tipo»: bookmark (En Quiero ver), «★ nota» or «Vista», the moon (Esta noche); else the three «Para ti» dots. Static. |
| «Dirigida por» → filmografía | `--duration-hover` · `--ease-out` (subrayado) · `--duration-press` · `--spring` (pill) | Hoy's reason pill splits into «Por qué» (spark) + the name as its own link (taller hit area, `.tonight-reason-person::after`); Quiero ver's expanded ficha links each director / creator. Subtle underline that lights on hover / focus (`personLinkClass`). Both open `/buscar?persona=<id>&rol=director`. |
| «Ver esta noche» `.tonight-pin` | `--duration-press` · `--spring` (press) · `--duration-pop` · `--spring` (luna) | The sheet's one primary action. Pending «Reservando…»; done, the crescent fills with `.spring-pop` only right after the tap (reopening the sheet shows it full, no pop) and the toast «Ver en Hoy» passes `durationMs: 6000` (an explicit duration beats the 4 s success default). The sheet never closes on its own. |
| Póster del muro `SearchPosterTile` | `--duration-morph` · `--ease-out` (viaje) · `press-scale` | The whole tile is the link: a tap sends the poster to the ficha (`SharedPoster`); there is no «+». IMDb on the poster's corner, the platform on a strip at its foot (bright when it is yours), what was typed marked in the title. |
| Fila «Fichas» `SearchResultRow` | `--duration-hover` · `--ease-out` (borde, chevron +2 px) · `press-scale` | FIL-I5-4, direction A: the glass row with a 56 px poster. Buscar's results left it for the wall; a person's «Otros trabajos» and the lifted copy of the anchored menu still use it. |
| Filtros `.buscar-filtro` | `--duration-tab` · `--ease-out` | Clear glass chips, 44 px; the chosen one (and «Mis plataformas» when on) turns white glass with dark text. Reduced motion: changes at once. |
| Mantener `.search-menu-*` (FIL-I8) | `--duration-pop` · `--spring` | Holding a row (420 ms, `useLongPress`) lifts it (scale 1.025) over a blurred scrim and pops the glass menu from its top-left. Transform/opacity only. Reduced motion: appears in place. |
| Vistazo `.buscar-vistazo` (FIL-I98) | `--duration-pop` · `--spring` (póster) · `--duration-enter` (fondo) · `--duration-sheet` · `--ease-out` (hoja) | Holding a poster (the results or a person's wall) lifts it (scale 1.06), dims and blurs the wall, and a glass sheet rises with the title's data, its platform, «Quiero ver» / «Vi esto» and three rows. The sheet goes down with the finger from its handle (`useSheetDragDismiss`); its entrance fills `backwards` so the drag shows (FIL-149). A short tap still opens the ficha. Reduced motion: appears in place. |
| Conteo `.num-ticker-col` | `--duration-morph` · `--ease-out` | «11 resultados» rolls like La cartelera's count (magicui Number Ticker); stays mounted while searching. Tabular digits. |
| «Buscando…» `.buscar-shiny` | 1.6 s linear loop | Light sweeps across the words (magicui Animated Shiny Text). Reduced motion: static mist. |
| Inicio: Recientes `.stagger-in` · Directores `.person-card-in` | `--duration-stagger` · 50 ms/item | Before typing: this device's recent searches (localStorage) and directors of your Favoritas / 4★+ (magicui Avatar Circles idea, as a rail). Photo ring lights white on hover. |
| Abrir un póster `.buscar-abriendo` (FIL-149) | `--duration-tab` · `--ease-out` · 150 ms de espera · giro 0.9 s | On a slow network the tapped poster dims and a small ring turns over it until the ficha opens (`useLinkStatus`). A ficha that opens at once never shows it. Reduced motion: the ring stays still. |

## Ficha (dirección A «Cartel», FIL-I4)

| Piece | Token | Notes |
| --- | --- | --- |
| Póster `poster-{id}` | `--duration-morph` · `--ease-out` | The SharedPoster morph from the tile **is** its entrance: the poster gets no `.ficha-enter` of its own. |
| Backdrop `.ficha-backdrop-a-img` | 1.2 s · `--ease-out` | Fade + scale 1.06 → 1, like La cartelera's `.ficha-backdrop`. |
| Entrada `.ficha-enter` | `--duration-stagger` · `--ease-out` · 60 ms per `--i` | Blur Fade: meta → título → chips → sinopsis → acciones; opacity + 8 px rise + blur(6px), fill `backwards`. |
| Sinopsis «Más» `.ficha-synopsis-text` | `--duration-morph` · `--ease-out` | `max-height` 3 lines → measured `scrollHeight`; «Menos» folds back. Bottom mask only while clamped. No «Más» when it fits. |
| «Ver esta noche» `.ficha-tonight` | `--duration-press` · `--spring` (press) · sheen 1.6 s × 2 | Shimmer twice, 1.2 s after landing; never a loop. Pinned = aura pill, moon `spring-pop` only right after the tap. |
| Grupo de acciones `.ficha-action` | `--duration-press` · `--spring` · `--duration-hover` colours | `press-scale` per button; Visto / Nota keep their `spring-fill` feedback. |
| Atrás `.back-pill` | `--duration-morph` · `--ease-out` | Disc on first paint, label blurs in (`.back-pill-in`, `--duration-enter`); folds to the disc while scrolling down, back on the way up. |
| Personas `.person-card` | `.stagger-in` (50 ms/card) · `--duration-press` · `--spring` | Glass cards enter with the shared stagger; tap = `press-scale`; hover (pointer only) lifts the rim. |
| Foto `.person-photo` | `--duration-enter` · `--ease-out` | Fade + scale 0.96 → 1. No photo, no circle: the name centres in the same card height. |
| Hojas (Visto, Nota) | `.sheet-rise` | Same sheets as before; never spring. |

Reduced motion: no entrance, no backdrop scale, no sheen; «Más» and the back pill change instantly (global rule).

## SharedPoster

React `<ViewTransition name={\`poster-${id}\`} share="morph">` via `SharedPoster` on tile → ficha paths (lists, buscar, deck, calendar, rail, ranking, watchlist).

`poster-{id}` must be mounted at most once per page. Where the same title can appear twice (PosterStack, the watchlist stage, the Perfil week strip next to «Últimas entradas»), pass `share={false}` to the secondary occurrence so only one tile owns the morph.

## Alertas (cristal sala, FIL-I27)

One live region (`aria-live="polite"`, `aria-relevant="additions text"`) stays mounted even when nothing is showing. `Alt+T` moves focus to it. A blocking error (an error that does not time out) uses `role="alert"`; other toasts are announced once by the region. Progress ticks do not change the accessible name — only the final title does.

| Variant | Stays |
| --- | --- |
| Éxito | 4 s |
| Info | 5 s |
| «Deshacer» | 7 s, with a light line that empties over that span |
| Error with an action, advertencia, progreso | Until dismissed or `updateToast` turns progreso into a finished variant |
| Error without an action | 8 s |
| `durationMs` set by the caller | That value, including `0` |

The clock lives in the store, so it does not restart when auth chrome swaps. It pauses while the pointer is over the toast, while focus is inside it, while it is pressed, and while the tab is hidden; the 7 s line pauses with the same holds. Hover, focus and press stack: leaving one does not resume if another still holds.

`prefers-reduced-motion`: `.toast-in` / `.toast-out` become a 120 ms opacity fade. No translate, no animated blur. The progress spinner stops. The light line is a transform written from the remaining time, not a CSS animation, so it still tracks the 7 s.

`prefers-reduced-transparency` and no `backdrop-filter` use a solid `rgb(24 28 35 / .97)`. `prefers-contrast: more` uses `rgb(10 12 15 / .97)` and a 2 px light edge.

Position: 12 px above the mobile dock (`4rem` dock + `0.75rem` air + the dock's own bottom pad / home indicator), 32 px bottom-center from `sm` (width 420). `/buscar` (dock at the top) uses `1.5rem` + the safe area. An open sheet (`html[data-sheet-open]`) or the keyboard (`data-keyboard="open"`) pins the stack 12 px under the top safe area so it does not cover the sheet's primary button. The stack grows upward from the dock. A burst of the same non-error collapses into one toast; errors are never evicted to make room for something else. Swipe dismisses at ≥ 0.11 px/ms or ≥ 45 px; otherwise it springs back. `Esc` dismisses the newest toast when a sheet is not open.

## Inicio (FIL-I85-1)

Canvas https://claude.ai/artifact/5ZLnCxnLj9noDUGDiLeJcG (page «Movimiento»).

| Piece | Token | Notes |
| --- | --- | --- |
| Entrada `.inicio-enter` | `--duration-stagger` · `--ease-out` · texto con `--cascade-2` | Extras first, then «Qué ver» with its line and buttons. Reuses `fade-up`. |
| Abanico `.inicio-deck-card.is-left` / `.is-right` | `--duration-fan` · `--spring` · `--cascade-1` | The two posters beside the opener open from behind it. The far ones do not move. |
| Flota `.inicio-deck-card.is-center` | `--duration-float` · ease-in-out | The opener rises 4 px and comes back. Transform only. |
| Pulso `.inicio-anillo.is-lit::before` | `--duration-pulse` · `--ease-out` | A ring of light leaves the rival's avatar while it is your move (FIL-I85-2). Transform and opacity. |
| Reparto `.inicio-boleto-carta` | `--duration-pop` · `--spring` · cascade | The posters of a «Hoy» ticket are dealt into their fan once. |
| Movimiento reducido `.inicio-enter` | `--duration-reduced` · linear | With reduced motion everything on Inicio only fades in; nothing fans, shines, floats or pulses (FIL-I85-6). |
| Brillo `.is-center::after` | `--duration-sheen` · `--ease-out` · `--delay-sheen` | One pass of light across the opener; a gradient moved by transform, never a blur. |
| Luz `.inicio-light` | `--duration-ambient-fast` · ease-in-out | Radial washes in the opener's colour (`--inicio-glow`, Catalog.posterAmbient; the accent without one). Opacity only, no `filter`. |
| Cristal encendido `.btn-cristal` · vidrio `.btn-vidrio` | `--duration-press` · `--spring` (press) · `--duration-hover` (rim) | «Abrir el mazo», Extras and the way back in Qué ver. Solid fills without `backdrop-filter` and with `prefers-reduced-transparency`. |

Reduced motion: no entrance, fan, float, sheen or breath; everything is in place from the first frame.

## Compartir tu top (FIL-154)

| Piece | Token | Notes |
| --- | --- | --- |
| Imagen lista `.top-hoja-imagen img` | `--duration-enter` · `--ease-out` | Opacity only, over the frame that held «Preparando tu imagen…»: nothing changes size when it arrives or when the year changes. Reduced motion: 120 ms. |

## Reduced motion

`prefers-reduced-motion: reduce` zeroes animations, transitions, and view-transition image pairs. The crystal confirm dialog is opacity-only (no translate), so the collapse stays a fade.

## Alertas · diálogo y Deshacer (FIL-I29)

Direction A «Cristal sala». The toast stays on the current `showToast` API (`durationMs: 7000`, action «Deshacer»). The light line is FIL-I27 and is not part of this dialog.

| Action | Pattern | Why |
| --- | --- | --- |
| Borrar lista | `ConfirmDialog` («Eliminar lista») | Deletes the list and its membership. The films stay. Impact («Contiene N títulos») and the note stay in the dialog. |
| Desconectar una app / Revocar un token | `ConfirmDialog` («Desconectar» / «Revocar») | The credential stops working immediately. |
| Quitar del diario (ficha, formulario, acciones) | Toast «Quitada de tu diario» + Deshacer 7 s | Only `watchedAt` is cleared. Nota, comentario and plataforma stay. Deshacer calls `restoreTitleWatched` after the clear in flight finishes, and only while `watchedAt` is still null. |
| Sacar a un miembro / Salir de una lista | Existing sheet | Still `MembersPanel`. Not `window.confirm`. Out of this cut. |
| Quitar de Quiero ver, quitar de una lista, revocar un link de invitación | No new dialog | Reversible or already immediate. This cut does not confirm them. |

The dialog is centered on the glass sheet material (`.glass-panel.glass-alert`), scrim `rgb(5 6 7 / 0.55)`, safe-area padding, targets at least 44 px. Open and close use `.confirm-fade-in` / `.confirm-fade-out` (opacity only). `prefers-reduced-transparency: reduce` drops the blur and uses a solid fill (`rgb(24 28 35 / 0.97)`). Initial focus is Cancel; Escape cancels; focus returns to the trigger.
