"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  saveFilmiaListAction,
  searchFilmiaListTitlesAction,
  setFilmiaListPublishedAction,
} from "@/app/actions/filmia-lists-admin";
import { FilmiaListDraftPanel } from "@/components/filmia-lists/admin/draft/FilmiaListDraftPanel";
import { ListItemOrderControls } from "@/components/ListItemOrderControls";
import { PosterImage } from "@/components/PosterImage";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { answerOr } from "@/lib/action-answer";
import { cn } from "@/lib/cn";
import {
  attributionLabel,
  filmiaListHref,
  validateFilmiaListMeta,
  type FilmiaListSource,
} from "@/lib/filmia-lists/core";
import { buttonClass, fieldClass, focusRing } from "@/lib/ui";

export type FilmiaEditorTitle = {
  catalogId: string;
  name: string;
  year: number | null;
  kind: "MOVIE" | "SERIES";
  posterPath: string | null;
  /** «Por confirmar»: a doubtful title from Claude's draft (FIL-I82-5). */
  pending?: boolean;
  /** Where it can be seen in Mexico, when known. */
  where?: string | null;
};

export type FilmiaEditorList = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  source: FilmiaListSource;
  saidBy: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  year: number | null;
  published: boolean;
  items: FilmiaEditorTitle[];
};

type Form = Omit<FilmiaEditorList, "id" | "slug" | "published" | "year"> & { id: string | null; year: string };

const EMPTY: Form = {
  id: null,
  name: "",
  description: "",
  source: "DIJO",
  saidBy: "",
  sourceName: "",
  sourceUrl: "",
  year: "",
  items: [],
};

const toForm = (list: FilmiaEditorList): Form => ({
  id: list.id,
  name: list.name,
  description: list.description ?? "",
  source: list.source,
  saidBy: list.saidBy ?? "",
  sourceName: list.sourceName ?? "",
  sourceUrl: list.sourceUrl ?? "",
  year: list.year ? String(list.year) : "",
  items: list.items,
});

const label = "flex flex-col gap-1 text-sm text-fog";

/** /admin/listas-filmia (FIL-I82-4): pick or create a list, fill its source, add and order titles, publish. */
export const FilmiaListsEditor = ({
  lists,
  aiOn = false,
  initialId = null,
}: {
  lists: FilmiaEditorList[];
  aiOn?: boolean;
  /** FIL-I87-3 · the list to open first (from a list's «Añadir películas»), else the first one. */
  initialId?: string | null;
}) => {
  const router = useRouter();
  const [selected, setSelected] = useState<string | null>(initialId ?? lists[0]?.id ?? null);
  const current = lists.find((list) => list.id === selected) ?? null;
  const [form, setForm] = useState<Form>(current ? toForm(current) : EMPTY);
  const [problems, setProblems] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<FilmiaEditorTitle[]>([]);

  // The list asked for while this one has changes not saved: the dialog decides.
  const [leaving, setLeaving] = useState<{ to: string | null } | null>(null);

  const pick = (id: string | null) => {
    if (id === selected && id !== null) return;
    if (JSON.stringify(current ? toForm(current) : EMPTY) !== JSON.stringify(form)) {
      setLeaving({ to: id });
      return;
    }
    show(id);
  };

  const show = (id: string | null) => {
    setLeaving(null);
    setSelected(id);
    const list = lists.find((row) => row.id === id);
    setForm(list ? toForm(list) : EMPTY);
    setProblems([]);
    setNotice(null);
  };

  useEffect(() => {
    const words = query.trim();
    if (words.length < 2) return;
    let live = true;
    const timer = setTimeout(async () => {
      const found = await answerOr(() => searchFilmiaListTitlesAction(words), (error) => {
        if (live) setProblems([error]);
        return [];
      });
      if (live) setHits(found);
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query]);

  const shownHits = query.trim().length >= 2 ? hits : [];
  const pendingCount = form.items.filter((item) => item.pending).length;
  const addDraft = (titles: FilmiaEditorTitle[]) =>
    setForm((prev) => {
      const have = new Set(prev.items.map((item) => item.catalogId));
      return { ...prev, items: [...prev.items, ...titles.filter((title) => !have.has(title.catalogId))] };
    });
  const confirm = (catalogId: string) =>
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.catalogId === catalogId ? { ...item, pending: false } : item)),
    }));
  const inList = useMemo(() => new Set(form.items.map((item) => item.catalogId)), [form.items]);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const move = (index: number, direction: "up" | "down") =>
    setForm((prev) => {
      const items = [...prev.items];
      const to = direction === "up" ? index - 1 : index + 1;
      if (to < 0 || to >= items.length) return prev;
      [items[index], items[to]] = [items[to]!, items[index]!];
      return { ...prev, items };
    });

  const save = () => {
    const local = validateFilmiaListMeta(form);
    if (local.length) {
      setProblems(local);
      return;
    }
    startTransition(async () => {
      const result = await answerOr(() => saveFilmiaListAction({
        id: form.id,
        name: form.name,
        description: form.description,
        source: form.source,
        saidBy: form.saidBy,
        sourceName: form.sourceName,
        sourceUrl: form.sourceUrl,
        year: form.year ? Number(form.year) : null,
        catalogIds: form.items.map((item) => item.catalogId),
        pendingCatalogIds: form.items.filter((item) => item.pending).map((item) => item.catalogId),
      }), (error) => ({ ok: false as const, problems: [error] }));
      if (!result.ok) {
        setProblems(result.problems);
        return;
      }
      setProblems([]);
      setNotice(current?.published ? "Guardada. Sigue publicada." : "Guardada como borrador.");
      setSelected(result.id);
      setForm((prev) => ({ ...prev, id: result.id }));
      router.refresh();
    });
  };

  const publish = (published: boolean) => {
    if (!current) return;
    startTransition(async () => {
      const result = await answerOr(() => setFilmiaListPublishedAction(current.id, published), (error) => ({ ok: false as const, problems: [error] }));
      if (!result.ok) {
        setProblems(result.problems);
        return;
      }
      setProblems([]);
      setNotice(published ? "Publicada: ya aparece en Listas." : "Despublicada: ya no aparece en Listas.");
      router.refresh();
    });
  };

  const dirty = current ? JSON.stringify(toForm(current)) !== JSON.stringify(form) : true;
  const publishBlocker = dirty ? "Guarda los cambios antes de publicar" : pendingCount > 0 ? "Confirma los títulos «por confirmar» antes de publicar" : undefined;

  return (
    <div className="flex flex-col gap-6" data-part="filmia-lists-admin">
      <ConfirmDialog
        open={leaving != null}
        onClose={() => setLeaving(null)}
        title="¿Dejar los cambios?"
        description={`Lo que cambiaste en «${form.name.trim() || "la lista nueva"}» no está guardado y se pierde.`}
        confirmLabel="Dejar los cambios"
        onConfirm={() => {
          if (leaving) show(leaving.to);
        }}
      />
      <section className="flex flex-col gap-2" aria-label="Tus listas">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-[0.08em] text-fog">Listas</h2>
          <button type="button" onClick={() => pick(null)} className={buttonClass({ variant: "secondary", size: "sm" })}>
            Nueva lista
          </button>
        </div>
        {lists.length === 0 ? (
          <p className="text-sm text-fog">Todavía no hay listas.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {lists.map((list) => (
              <li key={list.id}>
                <button
                  type="button"
                  onClick={() => pick(list.id)}
                  aria-current={list.id === selected ? "true" : undefined}
                  data-admin-filmia-list={list.slug}
                  className={cn(
                    "flex min-h-14 w-full flex-col justify-center rounded-2xl border bg-well px-4 py-2.5 text-left",
                    list.id === selected ? "border-accent" : "border-line hover:border-chrome",
                    focusRing,
                  )}
                >
                  <span className="font-semibold text-paper">{list.name}</span>
                  <span className="text-xs text-fog">
                    {attributionLabel(list)} · {list.items.length} títulos ·{" "}
                    <span className={list.published ? "text-success" : undefined}>
                      {list.published ? "publicada" : "borrador"}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-line bg-well p-4" aria-label="Editor">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-xl font-semibold text-paper">{form.id ? "Editar lista" : "Nueva lista"}</h2>
          {current ? (
            <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", current.published ? "bg-success/15 text-success" : "bg-chrome text-fog")}>
              {current.published ? "Publicada" : "Borrador"}
            </span>
          ) : null}
        </div>

        <label className={label}>
          Nombre
          <input className={fieldClass} value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={120} />
        </label>
        <label className={label}>
          Descripción (opcional)
          <textarea
            className={cn(fieldClass, "min-h-20")}
            value={form.description ?? ""}
            onChange={(e) => set("description", e.target.value)}
            maxLength={400}
          />
        </label>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm text-fog">Tipo</legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["DIJO", "Lo dijo alguien"],
                ["SELECCION", "Selección de Filmia"],
              ] as const
            ).map(([value, text]) => (
              <label
                key={value}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm",
                  form.source === value ? "border-accent text-paper" : "border-line text-fog",
                )}
              >
                <input
                  type="radio"
                  name="filmia-list-source"
                  value={value}
                  checked={form.source === value}
                  onChange={() => set("source", value)}
                  className="accent-[var(--color-accent)]"
                />
                {text}
              </label>
            ))}
          </div>
        </fieldset>

        {form.source === "DIJO" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={label}>
              Quién lo dijo
              <input className={fieldClass} value={form.saidBy ?? ""} onChange={(e) => set("saidBy", e.target.value)} maxLength={120} />
            </label>
            <label className={label}>
              Fuente
              <input
                className={fieldClass}
                value={form.sourceName ?? ""}
                onChange={(e) => set("sourceName", e.target.value)}
                placeholder="Entrevista, podcast, artículo…"
                maxLength={120}
              />
            </label>
            <label className={cn(label, "sm:col-span-2")}>
              Enlace a la fuente
              <input
                className={fieldClass}
                type="url"
                inputMode="url"
                value={form.sourceUrl ?? ""}
                onChange={(e) => set("sourceUrl", e.target.value)}
                placeholder="https://"
                maxLength={500}
              />
            </label>
          </div>
        ) : null}

        <label className={cn(label, "max-w-40")}>
          Año (opcional)
          <input
            className={fieldClass}
            inputMode="numeric"
            value={form.year}
            onChange={(e) => set("year", e.target.value.replace(/\D/g, "").slice(0, 4))}
          />
        </label>

        <FilmiaListDraftPanel aiOn={aiOn} pendingCount={pendingCount} onDraft={addDraft} />

        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-paper">Títulos ({form.items.length})</h3>
          {form.items.length === 0 ? (
            <p className="text-sm text-fog">Busca abajo y agrega títulos.</p>
          ) : (
            <ol className="flex flex-col gap-2" data-filmia-list-items>
              {form.items.map((item, index) => (
                <li
                  key={item.catalogId}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border px-2 py-1.5",
                    item.pending ? "border-star/60 bg-star/5" : "border-line",
                  )}
                  data-filmia-list-item-pending={item.pending ? "true" : undefined}
                >
                  <span className="w-5 text-right text-xs tabular-nums text-fog">{index + 1}</span>
                  <div className="w-9 shrink-0">
                    <PosterImage name={item.name} posterPath={item.posterPath} tmdbSize="w185" className="rounded-md" sizes="36px" />
                  </div>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm text-paper">
                      {item.name}
                      {item.year ? <span className="text-fog"> · {item.year}</span> : null}
                    </span>
                    {item.pending || item.where ? (
                      <span className="flex flex-wrap items-center gap-x-2 text-xs text-fog">
                        {item.pending ? (
                          <>
                            <span className="font-semibold text-star">Por confirmar</span>
                            <button
                              type="button"
                              onClick={() => confirm(item.catalogId)}
                              className={cn("min-h-8 rounded-full font-semibold text-accent underline-offset-2 hover:underline", focusRing)}
                              aria-label={`Confirmar ${item.name}`}
                            >
                              Confirmar
                            </button>
                          </>
                        ) : null}
                        {item.where ? <span className="truncate">{item.where}</span> : null}
                      </span>
                    ) : null}
                  </span>
                  <ListItemOrderControls
                    canMoveUp={index > 0}
                    canMoveDown={index < form.items.length - 1}
                    onMove={(direction) => move(index, direction)}
                  />
                  <button
                    type="button"
                    onClick={() => set("items", form.items.filter((row) => row.catalogId !== item.catalogId))}
                    className={cn("min-h-11 rounded-full px-3 text-xs text-fog hover:text-danger", focusRing)}
                    aria-label={`Quitar ${item.name}`}
                  >
                    Quitar
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <label className={label}>
            Buscar títulos en Filmia
            <input
              className={fieldClass}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nombre de la película o serie"
            />
          </label>
          {shownHits.length > 0 ? (
            <ul className="flex flex-col gap-1.5" data-filmia-list-hits>
              {shownHits.map((hit) => (
                <li key={hit.catalogId} className="flex items-center gap-3 rounded-xl px-2 py-1">
                  <div className="w-8 shrink-0">
                    <PosterImage name={hit.name} posterPath={hit.posterPath} tmdbSize="w185" className="rounded-md" sizes="32px" />
                  </div>
                  <span className="min-w-0 flex-1 truncate text-sm text-paper">
                    {hit.name}
                    <span className="text-fog">
                      {hit.year ? ` · ${hit.year}` : ""} · {hit.kind === "SERIES" ? "Serie" : "Película"}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={inList.has(hit.catalogId)}
                    onClick={() => set("items", [...form.items, hit])}
                    className={buttonClass({ variant: "secondary", size: "sm" })}
                  >
                    {inList.has(hit.catalogId) ? "Agregada" : "Agregar"}
                  </button>
                </li>
              ))}
            </ul>
          ) : query.trim().length >= 2 ? (
            <p className="text-sm text-fog">Sin resultados en el catálogo de Filmia.</p>
          ) : null}
        </div>

        {problems.length > 0 ? (
          <ul role="alert" className="flex flex-col gap-1 text-sm text-danger">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        ) : notice ? (
          <p role="status" className="text-sm text-success">
            {notice}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={save} disabled={pending} className={buttonClass({ variant: "primary" })}>
            {current?.published ? "Guardar cambios" : "Guardar borrador"}
          </button>
          {current ? (
            current.published ? (
              <button type="button" onClick={() => publish(false)} disabled={pending} className={buttonClass({ variant: "ghost" })}>
                Despublicar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => publish(true)}
                disabled={pending || publishBlocker !== undefined}
                title={publishBlocker}
                className={buttonClass({ variant: "success" })}
              >
                Publicar
              </button>
            )
          ) : null}
          {current?.published ? (
            <a href={filmiaListHref(current.slug)} className="text-sm text-star underline-offset-2 hover:underline">
              Ver en Listas →
            </a>
          ) : null}
        </div>
      </section>
    </div>
  );
};
