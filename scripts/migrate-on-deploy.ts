/**
 * FIL-49: runs before `next build` (see the build script). On a Vercel
 * production build it applies pending drizzle migrations to the production
 * database; a failed migration exits non-zero, so the build fails and Vercel
 * keeps the previous deployment live. Every other build skips.
 *   VERCEL_ENV=production DATABASE_URL_UNPOOLED=... tsx scripts/migrate-on-deploy.ts
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { migratePlan } from "./migrate-on-deploy-plan";

const plan = migratePlan(process.env);

if (plan.action === "skip") {
  console.log(`[migrar] Sin migrar: ${plan.reason}`);
  process.exit(0);
}

if (plan.action === "fail") {
  console.error(`[migrar] ✗ ${plan.message}`);
  process.exit(1);
}

console.log(`[migrar] Aplicando migraciones pendientes con ${plan.source} antes del build…`);

const bin = path.join(process.cwd(), "node_modules", ".bin", "drizzle-kit");
const result = spawnSync(bin, ["migrate"], {
  stdio: "inherit",
  // drizzle.config.ts reads DATABASE_URL_UNPOOLED first.
  env: { ...process.env, DATABASE_URL_UNPOOLED: plan.url },
});

if (result.error || result.status !== 0) {
  console.error(
    `[migrar] ✗ La migración falló (código ${result.status ?? "sin código"}). El build se detiene; Vercel deja el despliegue anterior.`,
  );
  process.exit(1);
}

console.log("[migrar] ✓ Base al día.");
