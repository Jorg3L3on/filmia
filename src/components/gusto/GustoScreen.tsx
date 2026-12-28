"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { answerNever, correctGusto, undoCorrectGusto, type NeverAnswer } from "@/app/actions/gusto";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { cn } from "@/lib/cn";
import { COMMON_ENTRIES, entryKey, entryLabel, type NeverEntry } from "@/lib/gusto/never-list";
import type { GustoLine, GustoView, NeverLine } from "@/lib/gusto/rules-portrait";
import { showToast } from "@/lib/toast";
import { TOAST_COPY } from "@/lib/toast-alerts";
import { buttonClass, focusRing, glassRowClass } from "@/lib/ui";

/**
 * «Tu gusto» (FIL-I64-2): what Filmia understands of the person, in three groups, each line with
 * its evidence and the person's corrections. Phone first; the existing sheet, chip and toast.
 */

const COLLAPSE_AFTER = 6;

export type LanguageOption = { code: string; label: string };

type Props = { view: GustoView; languages: readonly LanguageOption[]; /** Under 20 titles: only «Casi nunca» (the person can still add). */ few?: boolean };

const actionClass = buttonClass({ variant: "secondary", size: "sm", className: "press-scale" });

/** What can be picked in «Agregar»; one already chosen is white, like every chosen thing. */
const optionClass = (chosen = false) => cn("vidrio press-scale inline-flex min-h-11 items-center gap-2 px-4 text-sm font-medium", chosen && "vidrio-elegido", focusRing);

export const GustoScreen = ({ view, languages, few = false }: Props) => {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [states, setStates] = useState<Record<string, NeverLine["state"] | "gone">>({});
  const [added, setAdded] = useState<NeverLine[]>([]);
  const [pending, startTransition] = useTransition();

  const failed = () =>
    showToast({ title: "No se guardó", description: "Revisa tu conexión e inténtalo otra vez.", variant: "error" });

  const hide = (id: string) => setHidden((current) => new Set(current).add(id));
  const show = (id: string) =>
    setHidden((current) => {
      const next = new Set(current);
      next.delete(id);
      return next;
    });

  const undoCorrect = async (section: "tuyo" | "explorar", line: GustoLine) => {
    const id = `${section}/${line.key}`;
    show(id);
    const undone = await undoCorrectGusto(section, line.key).catch(() => null);
    if (undone?.ok) return;
    hide(id);
    showToast({ title: TOAST_COPY.couldNotUndo, description: TOAST_COPY.retryHint, variant: "error" });
  };

  const correct = (section: "tuyo" | "explorar", line: GustoLine) => {
    hide(`${section}/${line.key}`);
    startTransition(async () => {
      try {
        const result = await correctGusto(section, line.key);
        if (!result.ok) throw new Error(result.error);
        showToast({
          title: "Corregido",
          description: `Filmia ya no dirá «${line.name}».`,
          action: { label: "Deshacer", onClick: () => undoCorrect(section, line) },
        });
      } catch {
        show(`${section}/${line.key}`);
        failed();
      }
    });
  };

  const answer = (line: NeverLine, choice: NeverAnswer) => {
    const before = states[line.key];
    setStates((current) => ({ ...current, [line.key]: choice === "confirm" ? "confirmed" : "gone" }));
    startTransition(async () => {
      try {
        const result = await answerNever(line.entry.type, line.entry.value, choice);
        if (!result.ok) throw new Error(result.error);
        showToast({
          title: choice === "confirm" ? "Nunca más" : choice === "reject" ? "Anotado" : "Quitado",
          description:
            choice === "confirm"
              ? `Para ti e Inicio ya no te mostrarán ${line.name.toLowerCase()}.`
              : choice === "reject"
                ? `Filmia ya no dará por hecho que no ves ${line.name.toLowerCase()}.`
                : `${line.name} vuelve a aparecer.`,
        });
      } catch {
        setStates((current) => ({ ...current, [line.key]: before ?? line.state }));
        failed();
      }
    });
  };

  const add = (entry: Pick<NeverEntry, "type" | "value">, name: string) => {
    const key = entryKey(entry);
    const line: NeverLine = { entry, key, name, evidence: "Lo pediste tú.", state: "confirmed", source: "person" };
    const before = states[key];
    setAdded((current) => (current.some((item) => item.key === key) ? current : [...current, line]));
    setStates((current) => ({ ...current, [key]: "confirmed" }));
    startTransition(async () => {
      try {
        const result = await answerNever(entry.type, entry.value, "confirm");
        if (!result.ok) throw new Error(result.error);
        showToast({ title: "Nunca más", description: `Para ti e Inicio ya no te mostrarán ${name.toLowerCase()}.` });
      } catch {
        setAdded((current) => current.filter((item) => item.key !== key));
        // Back to what it was: a proposal of Filmia's must not stay as «Nunca se muestra».
        setStates((current) => {
          const next = { ...current };
          if (before) next[key] = before;
          else delete next[key];
          return next;
        });
        failed();
      }
    });
  };

  const nunca = [...view.nunca.filter((line) => !added.some((item) => item.key === line.key)), ...added]
    .map((line) => ({ ...line, state: states[line.key] ?? line.state }))
    .filter((line): line is NeverLine => line.state !== "gone");
  const tuyo = view.tuyo.filter((line) => !hidden.has(`tuyo/${line.key}`));
  const explorar = view.explorar.filter((line) => !hidden.has(`explorar/${line.key}`));
  const present = new Set(nunca.filter((line) => line.state === "confirmed").map((line) => line.key));

  return (
    <div className="space-y-9" data-pending={pending || undefined}>
      {few ? (
        <GustoTooLittle size={view.size} />
      ) : (
        <Section id="gusto-tuyo" title="Lo tuyo" empty="Aún no vemos un patrón claro. Califica lo que ves y aparecerá aquí.">
          {tuyo.map((line) => (
            <LineRow key={line.key} name={line.name} evidence={line.evidence}>
              <button type="button" className={actionClass} aria-label={`No es cierto: ${line.name}`} onClick={() => correct("tuyo", line)}>
                No es cierto
              </button>
            </LineRow>
          ))}
        </Section>
      )}

      <Section
        id="gusto-nunca"
        title="Casi nunca"
        empty="Nada por ahora. Si hay algo que nunca quieres ver, agrégalo."
        aside={<AddNever present={present} languages={languages} onAdd={add} />}
      >
        {nunca.map((line) => (
          <LineRow
            key={line.key}
            name={line.name}
            evidence={line.evidence}
            badge={line.state === "confirmed" ? "Nunca se muestra" : "Filmia lo nota"}
          >
            {line.state === "confirmed" ? (
              <button type="button" className={actionClass} aria-label={`Quitar: ${line.name}`} onClick={() => answer(line, "remove")}>
                Quitar
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className={actionClass}
                  aria-label={`Nunca me muestres: ${line.name}`}
                  onClick={() => answer(line, "confirm")}
                >
                  Nunca me muestres esto
                </button>
                <button type="button" className={actionClass} aria-label={`Sí me interesa: ${line.name}`} onClick={() => answer(line, "reject")}>
                  Sí me interesa
                </button>
              </>
            )}
          </LineRow>
        ))}
      </Section>

      {few ? null : (
        <Section id="gusto-explorar" title="Quieres explorar" empty="Cuando guardes mucho de algo que casi no ves, aparecerá aquí.">
          {explorar.map((line) => (
            <LineRow key={line.key} name={line.name} evidence={line.evidence}>
              <button type="button" className={actionClass} aria-label={`No es cierto: ${line.name}`} onClick={() => correct("explorar", line)}>
                No es cierto
              </button>
            </LineRow>
          ))}
        </Section>
      )}
    </div>
  );
};

export const Section = ({
  id,
  title,
  empty,
  aside,
  children,
}: {
  id: string;
  title: string;
  empty: string;
  aside?: React.ReactNode;
  children: React.ReactNode[];
}) => {
  const [open, setOpen] = useState(false);
  const items = children.flat();
  const shown = open ? items : items.slice(0, COLLAPSE_AFTER);
  return (
    <section aria-labelledby={`${id}-h`} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id={`${id}-h`} className="font-serif text-[1.375rem] leading-tight text-paper">
          {title}
        </h2>
        {aside}
      </div>
      {items.length === 0 ? (
        <p className="text-[14px] leading-snug text-fog">{empty}</p>
      ) : (
        <ul className={cn(glassRowClass, "divide-y divide-white/10")}>{shown}</ul>
      )}
      {items.length > COLLAPSE_AFTER ? (
        <button type="button" className={actionClass} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          {open ? "Ver menos" : `Ver todo (${items.length})`}
        </button>
      ) : null}
    </section>
  );
};

export const LineRow = ({
  name,
  evidence,
  badge,
  children,
}: {
  name: string;
  evidence: string;
  badge?: string;
  children: React.ReactNode;
}) => (
  <li className="space-y-1 px-4 py-3">
    <p className="text-[15px] font-semibold leading-snug text-paper">
      {name}
      {badge ? <span className="ml-2 text-sm font-normal text-fog">{badge}</span> : null}
    </p>
    <p className="text-sm leading-snug text-fog">{evidence}</p>
    <div className="flex flex-wrap gap-2 pt-1.5">{children}</div>
  </li>
);

/** Beside something that is already on the list: a tick, and the words for who cannot see it. */
const Chosen = () => (
  <>
    <span aria-hidden="true">✓</span>
    <span className="sr-only">, ya está en tu lista</span>
  </>
);

const AddNever = ({
  present,
  languages,
  onAdd,
}: {
  present: ReadonlySet<string>;
  languages: readonly LanguageOption[];
  onAdd: (entry: Pick<NeverEntry, "type" | "value">, name: string) => void;
}) => {
  const [open, setOpen] = useState(false);
  const [pickLanguage, setPickLanguage] = useState(false);
  const titleId = useId();
  const choose = (entry: Pick<NeverEntry, "type" | "value">, name: string) => {
    onAdd(entry, name);
    setOpen(false);
    setPickLanguage(false);
  };
  return (
    <>
      <button
        type="button"
        className={actionClass}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label="Agregar algo que nunca quieres ver"
      >
        Agregar
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} labelledBy={titleId}>
        <div className="flex flex-col gap-4 px-5 pt-3 pb-6">
          <SheetHandle className="self-center" />
          <h2 id={titleId} className="font-serif text-2xl text-paper">
            {pickLanguage ? "¿En qué idioma?" : "Nunca me muestres…"}
          </h2>
          <div className="flex flex-wrap gap-2" data-no-sheet-drag>
            {pickLanguage
              ? languages.map((language) => {
                  const entry = { type: "lang" as const, value: language.code };
                  const name = entryLabel(entry);
                  return (
                    <button
                      key={language.code}
                      type="button"
                      className={optionClass(present.has(entryKey(entry)))}
                      disabled={present.has(entryKey(entry))}
                      onClick={() => choose(entry, name)}
                    >
                      {language.label}
                      {present.has(entryKey(entry)) ? <Chosen /> : null}
                    </button>
                  );
                })
              : [
                  ...COMMON_ENTRIES.map((entry) => {
                    const name = entryLabel(entry);
                    return (
                      <button
                        key={entryKey(entry)}
                        type="button"
                        className={optionClass(present.has(entryKey(entry)))}
                        disabled={present.has(entryKey(entry))}
                        onClick={() => choose(entry, name)}
                      >
                        {name}
                        {present.has(entryKey(entry)) ? <Chosen /> : null}
                      </button>
                    );
                  }),
                  languages.length > 0 ? (
                    <button key="lang" type="button" className={optionClass()} onClick={() => setPickLanguage(true)}>
                      Cine en otro idioma…
                    </button>
                  ) : null,
                ]}
          </div>
          {pickLanguage ? (
            <button type="button" className={cn(actionClass, "self-start")} onClick={() => setPickLanguage(false)}>
              Volver
            </button>
          ) : null}
        </div>
      </Sheet>
    </>
  );
};

/** Under GUSTO_MIN_TITLES: what the screen says instead of three thin groups. */
export const GustoTooLittle = ({ size }: { size: number }) => (
  <div className="space-y-3 rounded-2xl border border-white/15 bg-white/[0.05] px-5 py-6">
    <h2 className="font-serif text-[1.375rem] leading-tight text-paper">Todavía te conozco poco</h2>
    <p className="text-[14px] leading-snug text-fog">
      {size === 0
        ? "Aún no tienes títulos."
        : `Llevas ${size} ${size === 1 ? "título" : "títulos"} entre vistos y guardados.`}{" "}
      Con 20 empiezo a notar lo tuyo.
    </p>
    <div className="flex flex-wrap gap-2">
      <Link href="/buscar" className={optionClass()}>
        Buscar algo que viste
      </Link>
      <Link href="/extras" className={optionClass()}>
        Jugar en Extras
      </Link>
    </div>
  </div>
);
