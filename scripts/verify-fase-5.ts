import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const assert = (condition: unknown, message: string) => {
  if (!condition) {
    throw new Error(message);
  }
};

const root = process.cwd();
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const exists = (file: string) => existsSync(path.join(root, file));

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const assertPng = (file: string, minBytes = 256) => {
  const full = path.join(root, file);
  assert(existsSync(full), `Missing ${file}`);
  const buf = readFileSync(full);
  assert(buf.length >= minBytes, `${file} looks empty (${buf.length} bytes)`);
  assert(
    buf.subarray(0, 8).equals(PNG_SIG),
    `${file} must be a PNG (bad signature)`,
  );
  assert(statSync(full).size > 0, `${file} size is 0`);
};

const run = () => {
  // JOR-217 — web app manifest + PWA icons + theme-color / apple Add to Home Screen
  assert(exists("src/app/manifest.ts"), "src/app/manifest.ts (Next MetadataRoute) required");
  const manifest = read("src/app/manifest.ts");
  assert(
    manifest.includes("MetadataRoute.Manifest") &&
      manifest.includes('name: "Filmia"') &&
      manifest.includes('short_name: "Filmia"') &&
      manifest.includes('start_url: "/"') &&
      manifest.includes('display: "standalone"') &&
      (manifest.includes("minimal-ui") || manifest.includes('"minimal-ui"')) &&
      manifest.includes("#0e1114") &&
      manifest.includes("theme_color") &&
      manifest.includes("background_color") &&
      manifest.includes("/icon-192.png") &&
      manifest.includes("/icon-512.png") &&
      manifest.includes("maskable"),
    "manifest.ts must declare Filmia name/short_name, start_url, standalone/minimal-ui, canvas theme/background, and PWA icons",
  );

  assertPng("public/icon-192.png");
  assertPng("public/icon-512.png");
  assertPng("public/icon-512-maskable.png");
  assertPng("public/apple-touch-icon.png");

  const layout = read("src/app/layout.tsx");
  assert(
    layout.includes("themeColor") &&
      layout.includes("#0e1114") &&
      layout.includes("appleWebApp") &&
      layout.includes("capable: true") &&
      layout.includes("/apple-touch-icon.png") &&
      layout.includes("applicationName"),
    "layout.tsx must keep themeColor #0e1114, appleWebApp capable, apple-touch-icon, applicationName",
  );

  // JOR-220 — viewport-fit=cover + safe-area top/bottom (chrome / tabs / sheets)
  assert(
    layout.includes('viewportFit: "cover"') || layout.includes("viewportFit: 'cover'"),
    "layout.tsx viewport must set viewportFit cover (JOR-220)",
  );
  assert(
    layout.includes("black-translucent") ||
      layout.includes('statusBarStyle: "black-translucent"'),
    "appleWebApp black-translucent pairs with viewport-fit=cover",
  );

  const appChrome = read("src/components/AppChrome.tsx");
  assert(
    appChrome.includes("safe-area-inset-bottom"),
    "AppChrome main must pad bottom safe-area (extends F1; JOR-220)",
  );

  const siteHeader = read("src/components/SiteHeader.tsx");
  assert(
    siteHeader.includes("safe-area-inset-top"),
    "SiteHeader must pad top safe-area for notch (JOR-220)",
  );

  const bottomNav = read("src/components/BottomNavShell.tsx");
  assert(
    bottomNav.includes("safe-area-inset-bottom"),
    "BottomNavShell (tabs) must pad bottom safe-area for home indicator (JOR-220)",
  );

  const ui = read("src/lib/ui.ts");
  assert(
    ui.includes("safe-area-inset-bottom") && ui.includes("sheetPanelClass"),
    "Sheet panel tokens must keep bottom safe-area (JOR-220)",
  );
  assert(
    ui.includes("safeAreaInsetTopClass") &&
      ui.includes("safeAreaInsetBottomClass") &&
      ui.includes("safeAreaTabBarPadClass") &&
      ui.includes("safeAreaMainPadClass") &&
      ui.includes("safeAreaToastBottomClass") &&
      ui.includes("safeAreaStickyUnderHeaderClass"),
    "ui.ts must export safe-area chrome tokens (JOR-220)",
  );

  const toastHost = read("src/components/ToastHost.tsx");
  assert(
    toastHost.includes("safe-area-inset-bottom") &&
      toastHost.includes("4rem+0.75rem+max(env(safe-area-inset-bottom),0.75rem)") &&
      toastHost.includes("calc(1.5rem+env(safe-area-inset-bottom))"),
    "ToastHost clears the dock by 12px (and the home indicator); /buscar uses the safe area (FIL-I27)",
  );

  const authScreen = read("src/components/AuthScreen.tsx");
  assert(
    authScreen.includes("safe-area-inset-top") &&
      authScreen.includes("safe-area-inset-bottom"),
    "AuthScreen must pad top and bottom safe-area (JOR-220)",
  );

  const buscarForm = read("src/components/tmdb-search/TmdbSearchForm.tsx");
  assert(
    buscarForm.includes("safe-area-inset-top") &&
      buscarForm.includes("sticky"),
    "Buscar sticky form must offset under header + notch (JOR-220)",
  );

  const sheet = read("src/components/Sheet.tsx");
  assert(
    sheet.includes("Safe-area") || sheet.toLowerCase().includes("safe-area"),
    "Sheet documents safe-area on panel class (JOR-220)",
  );

  // JOR-219 — minimal assets-only service worker (no diary/offline sync)
  assert(exists("public/sw.js"), "public/sw.js required (JOR-219)");
  assert(!exists("src/app/sw.ts"), "Prefer public/sw.js over App Router sw.ts (JOR-219)");
  const sw = read("public/sw.js");
  assert(
    /filmia-assets-v\d+/.test(sw) &&
      sw.includes("/_next/static/") &&
      sw.includes('mode === "navigate"') &&
      sw.includes('headers.has("rsc")') &&
      sw.includes("/api/") &&
      sw.includes("cache.put") &&
      !sw.toLowerCase().includes("indexeddb") &&
      !sw.toLowerCase().includes("backgroundsync"),
    "sw.js must cache assets only, skip navigate/RSC/API, and never sync diary data (JOR-219)",
  );
  assert(
    !/\b(syncDiary|diaryCache|BackgroundSync)\b/i.test(sw),
    "sw.js must not implement diary/offline sync (JOR-219)",
  );
  assert(
    sw.includes("icon-192.png") &&
      sw.includes("icon-512.png") &&
      sw.includes("apple-touch-icon.png"),
    "sw.js should precache PWA icons (JOR-219)",
  );

  assert(
    exists("src/components/ServiceWorkerRegister.tsx"),
    "ServiceWorkerRegister client component required (JOR-219)",
  );
  const swRegister = read("src/components/ServiceWorkerRegister.tsx");
  assert(
    swRegister.startsWith('"use client"') &&
      swRegister.includes('register("/sw.js"') &&
      swRegister.includes('NODE_ENV !== "production"') &&
      swRegister.includes("serviceWorker"),
    "ServiceWorkerRegister must be client-only, production-gated, register /sw.js (JOR-219)",
  );

  const appShell = read("src/components/AppShell.tsx");
  assert(
    appShell.includes("ServiceWorkerRegister") && !appShell.startsWith('"use client"'),
    "AppShell (server) must mount ServiceWorkerRegister (JOR-219)",
  );

  assert(
    !manifest.toLowerCase().includes("serviceworker") &&
      !manifest.toLowerCase().includes("service_worker"),
    "Manifest must not embed a service worker — register via client (JOR-219)",
  );

  const pkg = read("package.json");
  assert(
    !pkg.includes("next-pwa") &&
      !pkg.includes("@ducanh2912/next-pwa") &&
      !pkg.includes("@serwist/") &&
      !pkg.includes("serwist") &&
      !pkg.includes("workbox-webpack-plugin"),
    "Keep SW custom/tiny — no next-pwa/serwist/workbox deps (JOR-219)",
  );

  // JOR-218 — iPhone final pass (home → ficha → alta / standalone)
  assert(
    // FIL-I44-5: no header on phones, so sticky bars sit at the top (and pad for the notch); h-14 header from sm.
    ui.includes('safeAreaStickyUnderHeaderClass = "top-0 sm:top-[calc(3.5rem+env(safe-area-inset-top))]"') &&
      ui.includes("safeAreaInsetXPadClass") &&
      ui.includes("safe-area-inset-left") &&
      ui.includes("safe-area-inset-right"),
    "ui.ts sticky bars: top on phones, under the h-14 header from sm + export landscape X insets (JOR-218, FIL-I44-5)",
  );
  assert(
    !ui.includes('top-[calc(4rem+env(safe-area-inset-top))]'),
    "ui.ts must not keep the 4rem sticky gap under SiteHeader (JOR-218)",
  );
  assert(
    ui.includes("92dvh") && ui.includes("100dvh-env(safe-area-inset-top)"),
    "sheetPanelClass must cap height with dvh + top safe-area (JOR-218)",
  );
  assert(
    ui.includes("text-base") && ui.includes("fieldClass"),
    "fieldClass must use text-base on mobile to avoid iOS zoom (JOR-218)",
  );

  // Mobile searches from the dock (FIL-I3-3), docked under the h-12 header: the sticky chips sit
  // under that field (7.75 rem with the floating header, FIL-29); from sm up the top form is desktop only and they sit flush under the header.
  const buscarAdd = read("src/components/TmdbSearchAdd.tsx");
  assert(
    buscarForm.includes("3.5rem") &&
      buscarAdd.includes("top-[calc(3rem+env(safe-area-inset-top))]") &&
      // FIL-I44-5: no «Filmia» plate on phones, so the chips sit 4.25 rem (the field) under the notch.
      buscarAdd.includes("top-[calc(4.25rem+env(safe-area-inset-top))]") &&
      !buscarForm.includes("4rem+env(safe-area-inset-top)"),
    "Buscar sticky sits under the docked field on mobile and flush under SiteHeader from sm (JOR-218)",
  );

  assert(
    appChrome.includes("safe-area-inset-left") &&
      appChrome.includes("safe-area-inset-right"),
    "AppChrome main must pad landscape safe-area X (JOR-218)",
  );

  assert(
    siteHeader.includes("safeAreaInsetXPadClass") ||
      siteHeader.includes("safe-area-inset-left"),
    "SiteHeader must pad landscape safe-area X (JOR-218)",
  );
  assert(
    bottomNav.includes("safeAreaInsetXPadClass") ||
      bottomNav.includes("safe-area-inset-left"),
    "BottomNavShell must pad landscape safe-area X (JOR-218)",
  );

  const globals = read("src/app/globals.css");
  assert(
    globals.includes("overscroll-behavior: none") &&
      globals.includes("display-mode: standalone") &&
      globals.includes("-webkit-tap-highlight-color: transparent") &&
      globals.includes("100dvh"),
    "globals.css must harden standalone overscroll + tap + 100dvh (JOR-218)",
  );

  assert(
    layout.includes('interactiveWidget: "resizes-visual"') &&
      layout.includes("100dvh"),
    "layout viewport must set interactiveWidget resizes-visual (FIL-139: the keyboard reports its size) + body 100dvh (JOR-218)",
  );

  assert(
    authScreen.includes("flex-1") &&
      !authScreen.includes("min-h-[100dvh] w-full"),
    "AuthScreen must not double-stack 100dvh (standalone scroll quirk; JOR-218)",
  );

  const moreFilters = read("src/components/CatalogMoreFilters.tsx");
  const addToList = read("src/components/AddTitleToListCta.tsx");
  assert(
    moreFilters.includes("90dvh") && addToList.includes("88dvh"),
    "Sheet max-heights must use dvh not vh on iPhone (JOR-218)",
  );

  console.log(
    "✓ Fase 5 lote 1 (JOR-217): manifest.ts · icon-192/512/maskable · apple-touch-icon · theme-color + appleWebApp",
  );
  console.log(
    "✓ Fase 5 lote 2 (JOR-220): viewportFit=cover · SiteHeader top · BottomNav/AppChrome/sheets/toast bottom · Auth + Buscar sticky",
  );
  console.log(
    "✓ Fase 5 lote 3 (JOR-219): public/sw.js assets-only · ServiceWorkerRegister (prod) · no diary offline sync",
  );
  console.log(
    "✓ Fase 5 lote 4 (JOR-218): sticky h-12 flush · standalone overscroll · sheet dvh · landscape X · Auth 100dvh · iOS field zoom",
  );
};

run();
