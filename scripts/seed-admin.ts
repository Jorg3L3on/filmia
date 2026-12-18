import { config as loadEnv } from "dotenv";
import { assertLocalDatabase, assertTestEmail } from "./seed-admin-core";

/**
 * FIL-85 · The admin test account Plania signs in with to photograph /admin.
 *
 *   FILMIA_LOCAL_PG=1 DATABASE_URL=postgresql://<usuario>@localhost:5432/<copia> \
 *   npm run db:seed:admin -- admin@auditoria.test
 *
 * Creates the user if missing (onboarded, default lists, no password: the copy sets one per run
 * with db:set-password); a second run changes nothing. Refuses any address that is not `.test`
 * and any database that is not the local Postgres. Being admin comes from ADMIN_EMAILS in the
 * copy's env, not from the database.
 */
loadEnv({ path: ".env.local" });
loadEnv();

const main = async () => {
  const email = assertTestEmail(process.argv[2] ?? "");
  assertLocalDatabase([process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED]);
  const { installLocalPg, closeLocalPg } = await import("../src/db/local-pg");
  installLocalPg();
  try {
    const { seedTestAccount } = await import("./seed-admin-core");
    const result = await seedTestAccount(email);
    console.log(result.created ? `Cuenta creada: ${result.email}` : `Ya existía: ${result.email} (sin cambios)`);
  } finally {
    await closeLocalPg();
  }
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
