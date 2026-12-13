import type { Metadata } from "next";
import Link from "next/link";
import { RecienLlegoFull } from "@/components/recien-llego/RecienLlegoFull";
import { getUserStreamingPlatforms } from "@/lib/queries";
import { getRecienLlego } from "@/lib/recien-llego-store";
import { RECIEN_LLEGO_WINDOW_DAYS, parseRecienLlegoFilters } from "@/lib/recien-llego";
import { requireUserId } from "@/lib/session";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Recién llegó" };

/**
 * «Recién llegó», complete (FIL-I75-3): everything that reached the user's platforms in the
 * last 14 days, premieres first and then by day, 12 at a time. `?plataforma=&tipo=&pagina=`
 * opens it filtered (Hoy's «Ver las N» passes its chips).
 */
export default async function RecienLlegoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const userId = await requireUserId();
  const [platforms, query] = await Promise.all([getUserStreamingPlatforms(), searchParams]);
  const now = new Date();
  const { arrivals } = await getRecienLlego(userId, platforms, now).catch(() => ({ arrivals: [] }));
  return (
    <div className="mx-auto w-full max-w-5xl py-6">
      <header className="act-two-head rlp-head">
        <Link href="/" className={cn("rlp-back", focusRing)}>
          ← Hoy
        </Link>
        <h1 className="font-serif text-3xl">
          Recién <em>llegó</em>
        </h1>
        <p>Últimos {RECIEN_LLEGO_WINDOW_DAYS} días en tus plataformas</p>
      </header>
      <RecienLlegoFull
        arrivals={arrivals}
        userPlatforms={platforms}
        now={now.toISOString()}
        initial={parseRecienLlegoFilters(query)}
      />
    </div>
  );
}
