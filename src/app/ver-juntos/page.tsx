export const metadata = { title: "Ver juntos" } as const;

/** Empty screen: create a room (FIL-I68 skeleton). Nothing can be done yet. */
export default function VerJuntosPage() {
  return (
    <main className="flex flex-col gap-3">
      <h1 className="text-2xl font-semibold">Ver juntos</h1>
      <p className="text-sm opacity-70">Invita a alguien con un enlace y desliza sí o no hasta que coincidan.</p>
      <button type="button" disabled className="rounded-full border px-4 py-3 text-sm">Crear sala</button>
    </main>
  );
}
