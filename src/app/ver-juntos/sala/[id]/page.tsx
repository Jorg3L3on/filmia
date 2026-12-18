import { notFound } from "next/navigation";
import { resolveRoomVoter } from "@/app/actions/ver-juntos";

export const dynamic = "force-dynamic";

export const metadata = { title: "Tu sala · Ver juntos", robots: { index: false, follow: false } } as const;

/**
 * FIL-IDEA46 · the room screen: one address per room. Skeleton: it only knows the room exists and
 * that you are in it; step 2 adds the link with «Copiar» and «Compartir…», who joined, «Entrar a
 * deslizar» and the move to the step the room is on.
 */
export default async function SalaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const voter = await resolveRoomVoter(id);
  if (!voter) notFound();
  return (
    <main className="flex flex-col gap-3" data-sala-pantalla={id}>
      <h1 className="text-2xl font-semibold">Tu sala</h1>
      <p className="text-sm opacity-70">Aquí verás el enlace para invitar y entrarás a deslizar.</p>
    </main>
  );
}
