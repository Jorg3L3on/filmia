import { CreateRoom } from "@/components/ver-juntos/CreateRoom";

export const metadata = { title: "Ver juntos" } as const;

/** Create a room and get its one-use link (FIL-I68-2). */
export default function VerJuntosPage() {
  return (
    <main className="flex flex-col gap-3">
      <h1 className="text-2xl font-semibold">Ver juntos</h1>
      <p className="text-sm opacity-70">Invita a alguien con un enlace y desliza sí o no hasta que coincidan.</p>
      <CreateRoom />
    </main>
  );
}
