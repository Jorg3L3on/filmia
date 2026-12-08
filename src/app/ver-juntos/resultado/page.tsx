import { SAMPLE_RESULT } from "@/lib/ver-juntos/core";

export const metadata = { title: "Resultado · Ver juntos" } as const;

/** Empty screen: the result (FIL-I68 skeleton), shown with sample data. */
export default function ResultadoPage() {
  const match = SAMPLE_RESULT.matches[0];
  return (
    <main className="flex flex-col gap-3">
      <h1 className="text-2xl font-semibold">Resultado</h1>
      <p className="text-sm">{SAMPLE_RESULT.compatibility}% de compatibilidad</p>
      <div className="rounded-2xl border p-4 text-sm">{match.title} · {match.platform}</div>
    </main>
  );
}
