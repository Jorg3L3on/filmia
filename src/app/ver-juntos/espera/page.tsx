export const metadata = { title: "Espera · Ver juntos" } as const;

/** Empty screen: waiting for the other person (FIL-I68 skeleton). */
export default function EsperaPage() {
  return (
    <main className="flex flex-col gap-3">
      <h1 className="text-2xl font-semibold">Espera</h1>
      <p className="text-sm opacity-70">Falta que la otra persona termine.</p>
    </main>
  );
}
