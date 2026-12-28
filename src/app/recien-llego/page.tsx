import type { Metadata } from "next";
import { HoyReintentar } from "@/components/inicio/HoyReintentar";
import { BackDisc } from "@/components/PageHeader";
import { RecienLlegoFull } from "@/components/recien-llego/RecienLlegoFull";
import { getUserStreamingPlatforms } from "@/lib/queries";
import { getRecienLlego } from "@/lib/recien-llego-store";
import { RECIEN_LLEGO_WINDOW_DAYS } from "@/lib/recien-llego";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Recién llegó" };

/**
 * «Recién llegó», complete (FIL-I75-3): everything that reached the user's platforms in the
 * last 14 days, premieres first and then by day, 12 at a time. `?plataforma=&tipo=&pagina=&dias=`
 * opens it filtered and with those days open (Inicio's «Ver los N» passes its chips).
 */
export default async function RecienLlegoPage() {
  const userId = await requireUserId();
  const platforms = await getUserStreamingPlatforms();
  const now = new Date();
  const arrivals = await getRecienLlego(userId, platforms, now).then(
    (read) => read.arrivals,
    // A failed read is not «nothing new»: the page says it and offers to try again.
    (error: unknown) => {
      console.error("recien-llego: read failed", error);
      return null;
    },
  );
  return (
    <div className="rlp-pagina mx-auto w-full max-w-5xl py-6">
      <header className="rlp-head">
        <BackDisc href="/" label="Volver a Inicio" />
        <div className="min-w-0">
          <h1 className="font-serif">
            Recién <em>llegó</em>
          </h1>
          <p>Últimos {RECIEN_LLEGO_WINDOW_DAYS} días en tus plataformas</p>
        </div>
      </header>
      {arrivals ? (
        <RecienLlegoFull
          arrivals={arrivals}
          userPlatforms={platforms}
          now={now.toISOString()}
        />
      ) : (
        <HoyReintentar mensaje="No pudimos cargar lo que llegó a tus plataformas." />
      )}
    </div>
  );
}
