/**
 * FIL-I83-1 · the screen of one room (`/ver-juntos/sala/[id]`). Skeleton: the title and the room's
 * link when it was kept; step 2 adds «Copiar» and «Compartir…», who joined, «Entrar a deslizar» and
 * the move to the step the room is on.
 */
export function SalaScreen({ roomId, link }: { roomId: string; link: string | null }) {
  return (
    <main className="flex flex-col gap-3" data-sala-pantalla={roomId}>
      <h1 className="text-2xl font-semibold">Tu sala</h1>
      <p className="text-sm opacity-70">Aquí verás el enlace para invitar y entrarás a deslizar.</p>
      {link ? (
        <p className="break-all rounded-2xl border px-4 py-3 text-xs" data-sala-enlace>
          {link}
        </p>
      ) : null}
    </main>
  );
}
