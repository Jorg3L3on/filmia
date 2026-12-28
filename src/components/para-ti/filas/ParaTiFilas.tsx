"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { saveParaTiPrefs } from "@/app/actions/para-ti";
import { BarraAntojo } from "@/components/para-ti/filas/BarraAntojo";
import { FilasEsqueleto } from "@/components/para-ti/filas/Esqueleto";
import { Fila } from "@/components/para-ti/filas/Fila";
import { Filtros } from "@/components/para-ti/filas/Filtros";
import { Luz } from "@/components/para-ti/filas/Luz";
import { Pregunta } from "@/components/para-ti/filas/Pregunta";
import { useMenu, useTitulos } from "@/components/para-ti/filas/useAcciones";
import type { Platform } from "@/db/enums";
import { actionErrorMessage } from "@/lib/action-answer";
import type { FilaVista } from "@/lib/filas/types";
import { latestOnly } from "@/lib/optimistic-saves";
import { kindOfPrefs, scopeOfPrefs, type ParaTiPrefs } from "@/lib/pide/prefs";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";
import { buttonClass } from "@/lib/ui";

/**
 * Para ti: rows made for the person, and more of them as they scroll. The server sends the first
 * ones; the rest arrive before the end is in sight. The rows already loaded are kept while the app
 * is open, so coming back from a ficha lands on the same place.
 */

type Tramo = { filas: FilaVista[]; fin: boolean };
type Tramos = Record<string, Tramo>;

const savePrefs = latestOnly(saveParaTiPrefs);
const VIGENTE_MS = 30 * 60 * 1000;
const RUTA_API = "/api/para-ti/filas";

let memoria: { quien: string; tramos: Tramos; at: number } | null = null;

const recordar = (quien: string, tramos: Tramos) => {
  memoria = { quien, tramos, at: Date.now() };
};
const recuerdo = (quien: string): Tramos => (memoria && memoria.quien === quien && Date.now() - memoria.at < VIGENTE_MS ? memoria.tramos : {});

/** The rows on the page with the server's newest copy of the first ones; rows made again start over. */
const juntar = (before: Tramo | undefined, fresh: Tramo): Tramo => {
  const first = fresh.filas[0];
  if (!before || !first || !before.filas.some((fila) => fila.key === first.key)) return fresh;
  const newer = new Map(fresh.filas.map((fila) => [fila.key, fila]));
  return { filas: before.filas.map((fila) => newer.get(fila.key) ?? fila), fin: before.fin };
};

const pedir = async <T,>(body: Record<string, unknown>): Promise<T> => {
  const response = await fetch(RUTA_API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()) as T;
};

type Props = {
  /** Whose rows these are: what is remembered never crosses to another account. */
  quien: string;
  platforms: Platform[];
  prefs: ParaTiPrefs;
  filas: FilaVista[];
  fin: boolean;
};

export const ParaTiFilas = ({ quien, platforms, prefs: storedPrefs, filas: first, fin }: Props) => {
  const claveDe = useCallback((of: ParaTiPrefs) => `${scopeOfPrefs(of, platforms.length > 0)}:${kindOfPrefs(of)}`, [platforms.length]);
  const [prefs, setPrefs] = useState(storedPrefs);
  const [entrega, setEntrega] = useState(first);
  const [tramos, setTramos] = useState<Tramos>(() => {
    const kept = recuerdo(quien);
    const clave = claveDe(storedPrefs);
    return { ...kept, [clave]: juntar(kept[clave], { filas: first, fin }) };
  });
  // The page came again from the server (something was saved): its covers are the newest.
  if (entrega !== first) {
    setEntrega(first);
    const clave = claveDe(storedPrefs);
    setTramos((all) => ({ ...all, [clave]: juntar(all[clave], { filas: first, fin }) }));
  }
  const [failed, setFailed] = useState(false);
  const [quitadas, setQuitadas] = useState<ReadonlySet<string>>(new Set());
  const [enVista, setEnVista] = useState<string | null>(null);
  const clave = claveDe(prefs);
  const tramo = tramos[clave];
  const { sostener, sostenerEnRuta, alDia, capa } = useTitulos();
  const { abrir, hoja } = useMenu({
    onQuitar: useCallback((key: string) => setQuitadas((before) => new Set(before).add(key)), []),
    onVolver: useCallback((key: string) => setQuitadas((before) => new Set([...before].filter((one) => one !== key))), []),
  });

  useEffect(() => recordar(quien, tramos), [quien, tramos]);

  // Back from a ficha: the rows beyond the first ones may hold titles that were just watched.
  const vueltas = useRef(false);
  useEffect(() => {
    if (vueltas.current) return;
    vueltas.current = true;
    const known = new Set(first.map((fila) => fila.key));
    const otra = (tramo?.filas ?? []).filter((fila) => !known.has(fila.key)).map((fila) => fila.key);
    if (otra.length === 0) return;
    void pedir<{ filas: FilaVista[] }>({ otra })
      .then(({ filas }) => {
        const newer = new Map(filas.map((fila) => [fila.key, fila]));
        const asked = new Set(otra);
        setTramos((all) => {
          const of = all[clave];
          return of ? { ...all, [clave]: { ...of, filas: of.filas.flatMap((fila) => (asked.has(fila.key) ? (newer.get(fila.key) ?? []) : fila)) } } : all;
        });
      })
      .catch(() => undefined);
  }, [first, tramo, clave]);

  // ── More rows, before the end is in sight ──────────────────────────────────────────────
  const pidiendo = useRef(new Set<string>());
  const mas = useCallback(async () => {
    if (pidiendo.current.has(clave) || tramos[clave]?.fin) return;
    pidiendo.current.add(clave);
    setFailed(false);
    try {
      const next = await pedir<Tramo>({ prefs, shown: (tramos[clave]?.filas ?? []).map((fila) => fila.key) });
      setTramos((all) => {
        const before = all[clave]?.filas ?? [];
        const known = new Set(before.map((fila) => fila.key));
        return { ...all, [clave]: { filas: [...before, ...next.filas.filter((fila) => !known.has(fila.key))], fin: next.fin } };
      });
    } catch {
      setFailed(true);
    } finally {
      pidiendo.current.delete(clave);
    }
  }, [clave, prefs, tramos]);

  const finRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const end = finRef.current;
    if (!end || failed) return;
    // `mas` changes with every batch, so a tall screen keeps asking until the end is far again.
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && void mas(), { rootMargin: "0px 0px 1400px 0px" });
    observer.observe(end);
    return () => observer.disconnect();
  }, [mas, failed]);

  // ── The row on screen: it lends its light, and counts as passed by when nobody touches it ──
  const paso = useRef(new Map<string, boolean>());
  const cajaRef = useRef<HTMLDivElement>(null);
  const cuantas = tramo?.filas.length ?? 0;
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const key = (entry.target as HTMLElement).dataset.fila;
          if (!entry.isIntersecting || !key) continue;
          if (!paso.current.has(key)) paso.current.set(key, false);
          setEnVista(key);
        }
      },
      { rootMargin: "-38% 0px -61% 0px" },
    );
    cajaRef.current?.querySelectorAll("[data-fila]").forEach((fila) => observer.observe(fila));
    return () => observer.disconnect();
  }, [cuantas, clave, quitadas]);

  useEffect(() => {
    const seen = paso.current;
    const contar = () => {
      if (seen.size === 0) return;
      navigator.sendBeacon?.(RUTA_API, JSON.stringify({ vistas: [...seen].map(([key, touched]) => ({ key, touched })) }));
      seen.clear();
    };
    const oculta = () => document.visibilityState === "hidden" && contar();
    document.addEventListener("visibilitychange", oculta);
    return () => {
      document.removeEventListener("visibilitychange", oculta);
      contar();
    };
  }, []);

  const cambiar = (next: ParaTiPrefs) => {
    const before = prefs;
    setPrefs(next);
    setFailed(false);
    void savePrefs(next).catch((caught: unknown) => {
      setPrefs((current) => (current === next ? before : current));
      showActionError({ title: TOAST_COPY.couldNotSave, description: actionErrorMessage(caught) });
    });
  };

  const filas = useMemo(
    () =>
      (tramo?.filas ?? [])
        .filter((fila) => !quitadas.has(fila.key))
        .map((fila) => ({ fila, titles: alDia(fila.titles, fila.familia === "ruta") }))
        .filter(({ fila, titles }) => fila.familia === "gente" || titles.length > 0),
    [tramo, quitadas, alDia],
  );
  const color = (filas.find(({ fila }) => fila.key === enVista) ?? filas[0])?.titles.find((title) => title.ambient)?.ambient ?? null;

  return (
    <div className="fl" data-para-ti="pagina">
      <Luz color={color} />
      <header className="fl-tope">
        <h1 className="fl-h1">Para ti</h1>
      </header>
      <BarraAntojo />
      <Filtros platforms={platforms} prefs={prefs} onChange={cambiar} />
      <div
        ref={cajaRef}
        key={clave}
        className="fl-filas"
        onPointerDownCapture={(event) => {
          const key = (event.target as HTMLElement).closest<HTMLElement>("[data-fila]")?.dataset.fila;
          if (key) paso.current.set(key, true);
        }}
      >
        {filas.map(({ fila, titles }, index) =>
          fila.familia === "pregunta" ? (
            <Pregunta key={fila.key} clave={fila.key} title={titles[0]!} />
          ) : (
            <Fila key={fila.key} fila={fila} titles={titles} grande={index === 0 || fila.familia === "ano"} priority={index < 2} onHold={fila.familia === "ruta" ? sostenerEnRuta : sostener} onMenu={abrir} />
          ),
        )}
        {tramo?.fin && filas.length === 0 ? <p className="fl-vacio">Nada con estos filtros. Prende otra plataforma o quita «Series».</p> : null}
        {tramo?.fin ? null : (
          <div ref={finRef}>
            {failed ? (
              <div className="fl-vacio">
                <p>No cargaron más filas.</p>
                <button type="button" className={buttonClass({ variant: "secondary", className: "mt-3" })} onClick={() => void mas()}>
                  Reintentar
                </button>
              </div>
            ) : (
              <FilasEsqueleto grande={filas.length === 0} rows={filas.length === 0 ? 3 : 2} />
            )}
          </div>
        )}
      </div>
      {capa}
      {hoja}
    </div>
  );
};
