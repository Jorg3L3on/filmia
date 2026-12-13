import type { Metadata } from "next";
import { getUserStreamingPlatforms } from "@/lib/queries";
import { getRecienLlego } from "@/lib/recien-llego-store";
import { RECIEN_LLEGO_WINDOW_DAYS } from "@/lib/recien-llego";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Recién llegó" };

/**
 * «Recién llegó», complete (FIL-IDEA36 skeleton): everything that reached the user's platforms
 * in the last 14 days. The skeleton only reads the data and shows the heading; the list, the
 * platform and kind chips and «Ver 12 más» come in the page's own step.
 */
export default async function RecienLlegoPage() {
  const userId = await requireUserId();
  const platforms = await getUserStreamingPlatforms();
  const { arrivals } = await getRecienLlego(userId, platforms).catch(() => ({ arrivals: [] }));
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6" data-recien-llego="skeleton" data-recien-llego-count={arrivals.length}>
      <header className="act-two-head">
        <h1 className="font-serif text-3xl">
          Recién <em>llegó</em>
        </h1>
        <p>Últimos {RECIEN_LLEGO_WINDOW_DAYS} días en tus plataformas</p>
      </header>
    </div>
  );
}
