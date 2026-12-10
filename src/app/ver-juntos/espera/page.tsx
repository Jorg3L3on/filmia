import Link from "next/link";
import { redirect } from "next/navigation";
import { resolveRoomVoter } from "@/app/actions/ver-juntos";
import { AutoRefresh } from "@/components/ver-juntos/AutoRefresh";
import { VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";
import { loadRoomStatus } from "@/lib/ver-juntos/match-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Espera · Ver juntos" } as const;

/** Waiting for the other person (FIL-I68-5): only their progress, never their answers; it refreshes by itself. */
export default async function EsperaPage({ searchParams }: { searchParams: Promise<{ sala?: string }> }) {
  const { sala } = await searchParams;
  const voter = sala ? await resolveRoomVoter(sala) : null;
  const status = sala && voter ? await loadRoomStatus(sala, voter) : null;
  if (!sala || !status) {
    return (
      <main className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">Espera</h1>
        <p className="rounded-2xl border p-4 text-sm">No encontramos esta sala. Abre el enlace de invitación otra vez.</p>
      </main>
    );
  }
  if (status.state === "resultado") redirect(`${VER_JUNTOS_PATH}/resultado?sala=${sala}`);
  if (status.state === "votando") redirect(`${VER_JUNTOS_PATH}/deslizar?sala=${sala}`);
  const waitingGuest = status.state === "esperando-invitado";
  const percent = status.total > 0 ? Math.round((status.theirs / status.total) * 100) : 0;
  return (
    <main className="flex flex-col gap-3">
      <AutoRefresh />
      <h1 className="text-2xl font-semibold">Espera</h1>
      {waitingGuest ? (
        <p className="text-sm opacity-70">Falta que la otra persona abra tu enlace.</p>
      ) : (
        <>
          <p className="text-sm opacity-70">Ya terminaste. Falta que la otra persona termine.</p>
          <div
            role="progressbar"
            aria-label="Avance de la otra persona"
            aria-valuemin={0}
            aria-valuemax={status.total}
            aria-valuenow={status.theirs}
            className="h-2 w-full overflow-hidden rounded-full border"
          >
            <div className="h-full bg-current" style={{ width: `${percent}%` }} />
          </div>
          <p className="text-xs opacity-70" aria-live="polite">
            La otra persona va en {status.theirs} de {status.total}
          </p>
        </>
      )}
      <p className="text-xs opacity-70">Esta pantalla se actualiza sola. También puedes volver más tarde.</p>
      <Link href={`${VER_JUNTOS_PATH}/resultado?sala=${sala}`} className="rounded-full border px-4 py-3 text-center text-sm">
        Actualizar
      </Link>
    </main>
  );
}
