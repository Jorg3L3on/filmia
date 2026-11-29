import { config as loadEnv } from "dotenv";

/**
 * FIL-53 · Risómetro all at once: runs the same AI reader the para-ti cron runs each night
 * (FIL-I62-2), in a loop: send a Claude batch, wait for it, collect it, send the next, until
 * every Para ti title has Claude's reading. The cron sends 2,000 titles a night; this does the
 * whole catalog in one sitting (about 4 minutes per batch of 2,000).
 *
 *   npm run risometro:leer -- --env=<path to .env>            (local database)
 *   DATABASE_URL=<neon prod url> npm run risometro:leer -- --env=<path to .env> --prod
 *
 * Needs ANTHROPIC_API_KEY and the Risómetro switch ON in /admin; it never flips the switch.
 * It reads only titles already in Para ti's pools: pools are filled by the cron (prod) or by
 * `npm run para-ti:llenar` (local). Cost: about $0.05 per 1,000 titles (Haiku, Batch API).
 */

const args = process.argv.slice(2);
const flag = (name: string) => args.find((arg) => arg.startsWith(`--${name}=`))?.split("=").slice(1).join("=");

const envPath = flag("env");
if (envPath) {
  loadEnv({ path: envPath, quiet: true });
}
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const POLL_MS = 30_000;
const MAX_WAIT_MS = 60 * 60_000;
const MAX_BATCHES = 20;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const clock = () => new Date().toLocaleTimeString("es-MX", { hour12: false });

const main = async () => {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error("DATABASE_URL no está definida.");
  }
  if (!process.env.ANTHROPIC_API_KEY?.trim()) {
    throw new Error("ANTHROPIC_API_KEY no está definida (pásala con --env=<ruta al .env> o en el entorno).");
  }
  const host = new URL(url).hostname;
  const local = LOCAL_HOSTS.has(host);
  if (!local && !args.includes("--prod")) {
    throw new Error(`La base es ${host}, no local: agrega --prod para confirmar que quieres escribir ahí.`);
  }
  if (local) {
    process.env.FILMIA_LOCAL_PG = "1";
    const { installLocalPg } = await import("../src/db/local-pg");
    installLocalPg();
  }

  const { aiReaderStatus, runAiReader } = await import("../src/lib/tone/ai-store");

  const before = await aiReaderStatus();
  console.log(`Base: ${host} · ${before.poolTitles} títulos en Para ti · ${before.aiTitles} ya leídos por Claude (${before.model})`);
  if (!before.setting.enabled) {
    throw new Error("El Risómetro está apagado: enciéndelo en /admin y vuelve a correr esto.");
  }
  if (before.setting.pausedReason) {
    throw new Error(`El Risómetro está en pausa: ${before.setting.pausedReason}. Apágalo y enciéndelo en /admin tras arreglarlo.`);
  }
  if (before.poolTitles === 0) {
    console.log("No hay títulos en Para ti todavía: primero hay que llenar las reservas (el cron diario en prod).");
    return;
  }

  const total = { batches: 0, sent: 0, saved: 0 };
  const started = Date.now();
  let waitingSince: number | null = null;

  while (total.batches <= MAX_BATCHES) {
    const step = await runAiReader(new Date());

    if (step.collected > 0 || step.saved > 0) {
      total.saved += step.saved;
      console.log(`${clock()} · lote recogido: ${step.collected} respuestas, ${step.saved} guardadas`);
    }

    if (step.state === "sent") {
      total.batches += 1;
      total.sent += step.sent;
      waitingSince = Date.now();
      console.log(`${clock()} · lote ${total.batches} enviado: ${step.sent} títulos. Esperando a Claude…`);
    } else if (step.state === "waiting") {
      waitingSince ??= Date.now();
      if (Date.now() - waitingSince > MAX_WAIT_MS) {
        console.log("El lote lleva más de una hora en proceso: lo recoge el cron o la próxima corrida de este script.");
        break;
      }
    } else if (step.state === "idle") {
      console.log(`${clock()} · no queda nada por leer.`);
      break;
    } else {
      // off, paused, no-key or error: the reader already recorded it; stop and say why.
      console.log(`${clock()} · se detuvo (${step.state})${step.reason ? `: ${step.reason}` : ""}`);
      process.exitCode = 1;
      break;
    }

    await sleep(POLL_MS);
  }

  const after = await aiReaderStatus();
  const minutes = ((Date.now() - started) / 60_000).toFixed(1);
  console.log(
    `\nTotal: ${total.batches} lotes · ${total.sent} enviados · ${total.saved} guardados · ${minutes} min` +
      `\nAhora: ${after.aiTitles} de ${after.poolTitles} títulos de Para ti leídos por Claude`,
  );
};

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (process.env.FILMIA_LOCAL_PG === "1") {
      const { closeLocalPg } = await import("../src/db/local-pg");
      await closeLocalPg();
    }
  });
