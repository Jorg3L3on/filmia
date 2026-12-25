import fs from "node:fs";
import { IncrementalCache } from "next/dist/server/lib/incremental-cache/index.js";

/** Next's own data cache in memory, for tests of what `unstable_cache` keeps. */
export const memoryIncrementalCache = () =>
  new IncrementalCache({
    fs,
    dev: false,
    flushToDisk: false,
    minimalMode: false,
    serverDistDir: "/no-build-here",
    requestHeaders: {},
    maxMemoryCacheSize: 10_000_000,
    previewProps: { previewModeId: "", previewModeSigningKey: "", previewModeEncryptionKey: "" },
    prerenderManifest: { version: 4, routes: {}, dynamicRoutes: {}, notFoundRoutes: [], preview: {} },
  } as never);
