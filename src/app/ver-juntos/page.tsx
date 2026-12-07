import { SAMPLE_CARDS, SAMPLE_RESULT } from "@/lib/ver-juntos/core";

export const metadata = { title: "Ver juntos" } as const;

/** Empty screens of the room for two (FIL-IDEA23 skeleton): create, swipe, wait, result. */
export default function VerJuntosPage() {
  const card = SAMPLE_CARDS[0];
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-8 px-4 py-8">
      <section aria-labelledby="vj-crear" className="flex flex-col gap-3">
        <h1 id="vj-crear" className="text-2xl font-semibold">Ver juntos</h1>
        <p className="text-sm opacity-70">Invita a alguien con un enlace y desliza sí o no hasta que coincidan.</p>
        <button type="button" disabled className="rounded-full border px-4 py-3 text-sm">Crear sala</button>
      </section>
      <section aria-labelledby="vj-deslizar" className="flex flex-col gap-3">
        <h2 id="vj-deslizar" className="text-lg font-medium">Deslizar</h2>
        <div className="rounded-2xl border p-4 text-sm">{card.title} · {card.year}</div>
        <div className="flex gap-3">
          <button type="button" disabled className="flex-1 rounded-full border px-4 py-3 text-sm">No</button>
          <button type="button" disabled className="flex-1 rounded-full border px-4 py-3 text-sm">Sí</button>
        </div>
      </section>
      <section aria-labelledby="vj-espera" className="flex flex-col gap-2">
        <h2 id="vj-espera" className="text-lg font-medium">Espera</h2>
        <p className="text-sm opacity-70">Falta que la otra persona termine.</p>
      </section>
      <section aria-labelledby="vj-resultado" className="flex flex-col gap-2">
        <h2 id="vj-resultado" className="text-lg font-medium">Resultado</h2>
        <p className="text-sm">{SAMPLE_RESULT.compatibility}% de compatibilidad · {SAMPLE_RESULT.matches[0].title}</p>
      </section>
    </main>
  );
}
