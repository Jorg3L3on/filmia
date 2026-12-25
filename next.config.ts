import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  // iPad/LAN access in next dev (host != localhost)
  allowedDevOrigins: ["192.168.1.97", "localhost", "127.0.0.1"],
  // Hosting playbook (env names, migrate outside build, preview off): docs/vercel-playbook.md (JOR-213).
  // Do not run drizzle migrate from this config or from `next build`.
  devIndicators: false,
  // FIL-I10-6 L1: no `x-powered-by`, and CSP / framing / sniffing / referrer headers everywhere.
  poweredByHeader: false,
  // FIL-I33: Rutas were removed; old links land on Hoy.
  redirects: async () => [
    { source: "/rutas", destination: "/", permanent: false },
    { source: "/rutas/:path*", destination: "/", permanent: false },
    // FIL-I88-1: the deck lives in Inicio only; the old page and any link to it land there.
    { source: "/que-ver", destination: "/", permanent: false },
    { source: "/que-ver/:path*", destination: "/", permanent: false },
  ],
  headers: async () => [
    { source: "/:path*", headers: securityHeaders(process.env.NODE_ENV !== "production") },
  ],
  serverExternalPackages: ["@neondatabase/serverless", "sharp"],
  // Auth-gated pages keep `export const dynamic = "force-dynamic"` (a string
  // literal — Next cannot parse a shared constant) so Neon HTTP fetches are
  // not shared across users. Do not enable cacheComponents: it drops
  // `dynamic` and would prerender cookie reads in the root layout.
  // staleTimes.dynamic lets warm soft-nav reuse the client RSC payload so
  // those routes skip a blank loading.tsx flash. Public TMDB/OMDb use
  // unstable_cache (86400s) with tags tmdb-metadata / omdb-metadata so
  // force-dynamic pages still share safe metadata. Saves call
  // refreshAfterSave, never revalidatePath (FIL-123). Route audit: src/lib/rendering.ts (JOR-215).
  experimental: {
    // FIL-74: keep Next.js security-advisory checks on (the default, made explicit
    // by `next upgrade --agent=security`); `next build` stops when the installed
    // version has a published advisory.
    agentUpgrade: "security",
    staleTimes: {
      dynamic: 30,
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "image.tmdb.org",
        pathname: "/t/p/**",
      },
      {
        protocol: "https",
        hostname: "media.themoviedb.org",
        pathname: "/t/p/**",
      },
      {
        protocol: "https",
        hostname: "upload.wikimedia.org",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;
