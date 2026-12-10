import { SAMPLE_CARDS } from "@/lib/ver-juntos/core";

export const metadata = { title: "Deslizar · Ver juntos" } as const;

/** Empty screen: swipe the deck (FIL-I68 skeleton), shown with one sample card. */
export default function DeslizarPage() {
  const card = SAMPLE_CARDS[0];
  return (
    <main className="flex flex-col gap-3">
      <h1 className="text-2xl font-semibold">Deslizar</h1>
      <div className="rounded-2xl border p-4 text-sm">{card.title} · {card.year}</div>
      <div className="flex gap-3">
        <button type="button" disabled className="flex-1 rounded-full border px-4 py-3 text-sm">No</button>
        <button type="button" disabled className="flex-1 rounded-full border px-4 py-3 text-sm">Sí</button>
      </div>
    </main>
  );
}
