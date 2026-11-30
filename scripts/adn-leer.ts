import { config as loadEnv } from "dotenv";

/**
 * FIL-I65-2 · ADN on the LOCAL database: runs the nightly reader in a loop until every catalog
 * title with a poster carries a reading, then the agreement check.
 *
 *   FILMIA_LOCAL_PG=1 DATABASE_URL=postgresql://<usuario>@localhost:5432/<base> \
 *   DATABASE_URL_UNPOOLED=… npm run adn:leer [-- --claude]
 *
 * By default it answers with the fake reader (`src/lib/adn/fake-reader.ts`): no network, no cost.
 * `--claude` uses the real Message Batches API, only when ANTHROPIC_API_KEY is in the local env and
 * the AI switch of that local database is on. Refuses any non-local host.
 */

loadEnv({ path: ".env.local" });
loadEnv();

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

const main = async () => {
  for (const raw of [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED]) {
    if (!raw) continue;
    const host = new URL(raw.replace(/^["']|["']$/g, "")).hostname.toLowerCase();
    if (!LOCAL_HOSTS.has(host)) throw new Error(`Rechazado: ${host} no es local.`);
  }
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL no está definida.");
  const { installLocalPg, closeLocalPg } = await import("../src/db/local-pg");
  installLocalPg();
  const { runAdnAgreement, runAdnReader, adnStatus } = await import("../src/lib/adn/store");
  const real = process.argv.includes("--claude");
  let client;
  if (real) {
    if (!process.env.ANTHROPIC_API_KEY?.trim()) throw new Error("--claude necesita ANTHROPIC_API_KEY en el entorno local.");
    client = (await import("../src/lib/gusto/ai-client")).gustoAiClient;
  } else {
    client = (await import("../src/lib/adn/fake-reader")).fakeAiClient().client;
  }

  const started = Date.now();
  for (let round = 1; round <= 20; round += 1) {
    const summary = await runAdnReader(client);
    console.log(`Ronda ${round}: ${summary.state} · recogidos ${summary.collected} · guardados ${summary.saved} · enviados ${summary.sent}`);
    if (summary.state !== "sent") break;
    if (real) break; // a real batch takes minutes to hours: run again later to collect it
  }
  for (let round = 1; round <= 2; round += 1) {
    const summary = await runAdnAgreement(client);
    console.log(`Acuerdo ${round}: ${summary.state} · recogidos ${summary.collected} · guardados ${summary.saved} · enviados ${summary.sent}`);
    if (summary.state !== "sent" || real) break;
  }
  const status = await adnStatus();
  console.log(
    `Leídos ${status.read} · faltan ${status.pending} · acuerdo ${status.agreement ? `r ${status.agreement.meanR} · diferencia ${status.agreement.mad}` : "—"} · ${Date.now() - started} ms · ${real ? "Claude" : "lector falso"}`,
  );
  await closeLocalPg();
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
