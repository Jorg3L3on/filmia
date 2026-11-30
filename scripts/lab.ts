import { config as loadEnv } from "dotenv";

/**
 * FIL-I65-1 · El laboratorio on the LOCAL database: the same hold-out test /admin runs in
 * production, printed as counts.
 *
 *   FILMIA_LOCAL_PG=1 DATABASE_URL=postgresql://<usuario>@localhost:5432/<base> \
 *   DATABASE_URL_UNPOOLED=… npm run lab -- [--cuenta cinefila@laboratorio.test] [--min 20] [--guardar]
 *
 * Refuses any non-local host before it imports the database module. `--guardar` stores the report
 * in AppSetting `lab.last` of that local database (what /admin shows).
 */

loadEnv({ path: ".env.local" });
loadEnv();

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

const assertLocal = () => {
  for (const raw of [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED]) {
    if (!raw) continue;
    const host = new URL(raw.replace(/^["']|["']$/g, "")).hostname.toLowerCase();
    if (!LOCAL_HOSTS.has(host)) throw new Error(`Rechazado: ${host} no es local. El laboratorio local solo corre en el Postgres local.`);
  }
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL no está definida.");
};

const argValue = (name: string) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
};

const main = async () => {
  assertLocal();
  const { installLocalPg, closeLocalPg } = await import("../src/db/local-pg");
  installLocalPg();
  const { eq } = await import("drizzle-orm");
  const { db, users } = await import("../src/db/index");
  const { runLab, storeLabReport } = await import("../src/lib/lab/run");

  const email = argValue("--cuenta");
  let userIds: string[] | undefined;
  if (email) {
    const user = await db.query.users.findFirst({ where: eq(users.email, email.toLowerCase()), columns: { id: true } });
    if (!user) throw new Error(`No hay cuenta ${email} en esta base.`);
    userIds = [user.id];
  }
  const minSaved = argValue("--min") ? Number(argValue("--min")) : undefined;
  const report = await runLab({ userIds, minSaved, budgetMs: Number.POSITIVE_INFINITY });

  console.log(`Base: ${new URL(process.env.DATABASE_URL!).pathname.slice(1)} (local)`);
  console.log(
    `Cuentas: ${report.accounts} · escondidos: ${report.rankings[0]?.hidden ?? 0} · títulos por cuenta: ${report.poolSize} · ${report.ms} ms`,
  );
  console.log(["Orden".padEnd(18), "top 3", "top 10", "1.ª pant.", "top 50", "mediana"].join("  "));
  for (const row of report.rankings) {
    console.log(
      [
        row.label.padEnd(18),
        String(row.top3).padStart(5),
        String(row.top10).padStart(6),
        String(row.firstScreen).padStart(9),
        String(row.top50).padStart(6),
        String(row.medianRank ?? "—").padStart(7),
      ].join("  "),
    );
  }
  if (process.argv.includes("--guardar")) {
    await storeLabReport(report);
    console.log("Guardado en AppSetting lab.last.");
  }
  await closeLocalPg();
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
