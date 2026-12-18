import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { cn } from "@/lib/cn";
import { attributionLabel } from "@/lib/filmia-lists/core";
import { getAllFilmiaLists } from "@/lib/filmia-lists/store";
import { focusRing } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const generateMetadata = async () => {
  await requireAdmin();
  return { title: "Admin · Listas de Filmia", robots: { index: false, follow: false } };
};

/**
 * /admin/listas-filmia (FIL-IDEA45): the editor for Filmia's lists. Shell for now: it names every
 * list and whether it is published. Plan step 4 adds creating, ordering and publishing; step 5 the
 * Claude draft.
 */
export default async function AdminFilmiaListsPage() {
  await requireAdmin();
  const lists = await getAllFilmiaLists();
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 pb-10" data-admin-filmia-lists>
      <header className="flex flex-col gap-1.5">
        <p className="text-xs uppercase tracking-[0.08em] text-fog">
          <Link href="/admin" className={cn("hover:text-paper", focusRing)}>
            Admin
          </Link>{" "}
          · solo tú
        </p>
        <h1 className="font-serif text-[2.1rem] font-semibold leading-tight text-paper">Listas de Filmia</h1>
        <p className="text-sm text-fog">Pronto podrás crear, ordenar y publicar listas desde aquí.</p>
      </header>
      {lists.length === 0 ? (
        <p className="text-sm text-fog">Todavía no hay listas.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {lists.map((list) => (
            <li
              key={list.id}
              data-admin-filmia-list={list.slug}
              className="flex min-h-14 flex-col justify-center rounded-2xl border border-line bg-well px-4 py-2.5"
            >
              <span className="font-semibold text-paper">{list.name}</span>
              <span className="text-xs text-fog">
                {attributionLabel(list)} · {list.publishedAt ? "publicada" : "borrador"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
