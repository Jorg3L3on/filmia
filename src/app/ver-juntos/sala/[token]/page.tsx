export const dynamic = "force-dynamic";

export const metadata = { title: "Ver juntos", robots: { index: false, follow: false } } as const;

/** Welcome of whoever opens the link (FIL-IDEA23 skeleton); the real states arrive in step 2. */
export default function SalaPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 py-8">
      <h1 className="text-2xl font-semibold">Te invitaron a ver juntos</h1>
      <p className="text-sm opacity-70">Desliza sí o no en 24 tarjetas; Filmia te dice qué coincide.</p>
      <button type="button" disabled className="rounded-full border px-4 py-3 text-sm">Empezar</button>
    </main>
  );
}
