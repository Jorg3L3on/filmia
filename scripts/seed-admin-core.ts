import { createId } from "@paralleldrive/cuid2";
import { eq } from "drizzle-orm";

/**
 * FIL-85 · A test account for Plania's photos of /admin. Only addresses on the reserved `.test`
 * domain (RFC 2606) are accepted, so this can never make or touch a real person's account.
 */
export const assertTestEmail = (raw: string) => {
  const email = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.test$/.test(email)) {
    throw new Error(`Rechazado: «${raw}» no es una dirección de prueba (.test).`);
  }
  return email;
};

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/** Local Postgres only: refuses Neon and any other host before the database module loads. */
export const assertLocalDatabase = (urls: Array<string | undefined>) => {
  const given = urls.filter((value): value is string => Boolean(value?.trim()));
  if (given.length === 0) throw new Error("DATABASE_URL no está definida.");
  for (const raw of given) {
    const host = new URL(raw.trim().replace(/^["']|["']$/g, "")).hostname.toLowerCase();
    if (!LOCAL_HOSTS.has(host)) {
      throw new Error(`Rechazado: ${host} no es el Postgres local. Este seed solo corre en local.`);
    }
  }
};

/**
 * Creates the account if it is missing, onboarded and with its default lists; a second run
 * changes nothing. No password: the copy sets one per run (`npm run db:set-password`).
 */
export const seedTestAccount = async (raw: string) => {
  const email = assertTestEmail(raw);
  // Loaded here so the pure checks above import nothing that opens a database.
  const { db, users } = await import("@/db");
  const { ensureDefaultLists } = await import("@/lib/lists");
  const existing = await db.query.users.findFirst({
    where: eq(users.email, email),
    columns: { id: true, onboardedAt: true },
  });

  if (existing) {
    if (!existing.onboardedAt) {
      await db.update(users).set({ onboardedAt: new Date() }).where(eq(users.id, existing.id));
    }
    await ensureDefaultLists(existing.id);
    return { id: existing.id, email, created: false };
  }

  const id = createId();
  await db.insert(users).values({ id, email, name: "Admin de prueba", onboardedAt: new Date() });
  await ensureDefaultLists(id);
  return { id, email, created: true };
};
