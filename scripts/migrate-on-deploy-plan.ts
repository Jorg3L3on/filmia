/**
 * FIL-49: decides whether a build migrates the database before `next build`.
 * Only a Vercel production build migrates (Neon); local, CI and any preview
 * build skip. Messages name variables, never their values.
 */
import { sanitizeDatabaseUrl } from "../src/lib/database-url";

export type MigratePlan =
  | { action: "skip"; reason: string }
  | { action: "migrate"; url: string; source: "DATABASE_URL_UNPOOLED" | "DATABASE_URL" }
  | { action: "fail"; message: string };

const filled = (value: string | undefined) =>
  value != null && value.trim() !== "" ? value : undefined;

export const migratePlan = (env: Record<string, string | undefined>): MigratePlan => {
  if (env.VERCEL_ENV !== "production") {
    return {
      action: "skip",
      reason: `VERCEL_ENV=${env.VERCEL_ENV ?? "(sin definir)"}: solo el despliegue de producción migra la base.`,
    };
  }

  const unpooled = filled(env.DATABASE_URL_UNPOOLED);
  const pooled = filled(env.DATABASE_URL);
  const source = unpooled ? "DATABASE_URL_UNPOOLED" : pooled ? "DATABASE_URL" : null;

  if (!source) {
    return {
      action: "fail",
      message:
        "Falta DATABASE_URL_UNPOOLED (o DATABASE_URL) en las variables de Production de Vercel: no se puede migrar la base antes del build.",
    };
  }

  try {
    return { action: "migrate", source, url: sanitizeDatabaseUrl(unpooled ?? pooled) };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "URL inválida";
    return { action: "fail", message: `${source} no sirve para migrar: ${detail}` };
  }
};
