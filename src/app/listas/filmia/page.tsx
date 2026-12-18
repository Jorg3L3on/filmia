import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Listas de Filmia" } as const;

/**
 * FIL-IDEA45 · «Ver todas»: every published Filmia list with the «Lo dijo alguien / Selección de
 * Filmia» filter. Empty shell for now; plan step 3 fills it.
 */
export default async function FilmiaListsPage() {
  await requireUserId();
  return (
    <div className="space-y-8" data-filmia-lists>
      <PageHeader title="Listas de Filmia" backHref="/listas" backLabel="Volver a Listas" />
      <EmptyState variant="listas" title="Pronto" description="Aquí verás todas las listas que arma Filmia." />
    </div>
  );
}
