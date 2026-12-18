import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { attributionLabel } from "@/lib/filmia-lists/core";
import { getFilmiaListBySlug } from "@/lib/filmia-lists/store";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * FIL-IDEA45 · one Filmia list. Shell for now: name and who said it. Plan step 2 adds the source
 * link, «Has visto N de M», where to watch each title in Mexico and «Todas a Quiero ver».
 */
export default async function FilmiaListPage({ params }: { params: Promise<{ slug: string }> }) {
  await requireUserId();
  const { slug } = await params;
  const list = await getFilmiaListBySlug(decodeURIComponent(slug));
  if (!list) notFound();
  return (
    <div className="space-y-8" data-filmia-list={list.slug}>
      <PageHeader
        title={list.name}
        description={attributionLabel(list)}
        backHref="/listas"
        backLabel="Volver a Listas"
      />
    </div>
  );
}
