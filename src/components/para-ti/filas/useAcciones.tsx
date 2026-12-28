"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { decirDeFila, guardarFilaComoLista, type DichoDeFila } from "@/app/actions/filas";
import { deleteList } from "@/app/actions/lists";
import { MenuFila } from "@/components/para-ti/filas/MenuFila";
import type { AlSostener } from "@/components/para-ti/filas/piezas";
import { Vistazo } from "@/components/para-ti/filas/Vistazo";
import { useDecision, type DecisionHost, type DecisionTitle } from "@/components/para-ti/useDecision";
import type { FilaTitulo, FilaVista } from "@/lib/filas/types";
import { showToast } from "@/lib/toast";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";

/** What the person can do from any of Para ti's row pages: hold a cover, or open a row's «···». */

type Marcas = ReadonlySet<string>;
const NADA: Marcas = new Set();

const useMarcas = (): [Marcas, DecisionHost] => {
  const [marcas, setMarcas] = useState<Marcas>(NADA);
  const host = useMemo<DecisionHost>(
    () => ({
      remove: (key) => setMarcas((before) => new Set(before).add(key)),
      restore: (key) => setMarcas((before) => new Set([...before].filter((one) => one !== key))),
    }),
    [],
  );
  return [marcas, host];
};

const decidir = (title: FilaTitulo): DecisionTitle => ({ catalogId: title.key, tmdbId: title.tmdbId, kind: title.kind, name: title.name, year: title.year, posterPath: title.posterPath });

export type Titulos = {
  sostener: AlSostener;
  /** The same on a route: a seen title stays with its check, and there is nothing to dismiss. */
  sostenerEnRuta: AlSostener;
  /** The covers as they are after what the person just did. */
  alDia: (titles: readonly FilaTitulo[], enRuta?: boolean) => FilaTitulo[];
  capa: ReactNode;
};

export const useTitulos = (): Titulos => {
  const [fuera, hostFuera] = useMarcas();
  const [vistas, hostVistas] = useMarcas();
  const [guardadas, hostGuardadas] = useMarcas();
  const { dismiss } = useDecision(hostFuera);
  const { seen } = useDecision(hostVistas);
  const { save } = useDecision(hostGuardadas);
  const [viendo, setViendo] = useState<{ title: FilaTitulo; enRuta: boolean } | null>(null);
  const alDia = useCallback(
    (titles: readonly FilaTitulo[], enRuta = false) =>
      titles
        .filter((title) => !fuera.has(title.key) && (enRuta || title.seen || !vistas.has(title.key)))
        .map((title) => (vistas.has(title.key) || guardadas.has(title.key) ? { ...title, seen: title.seen || vistas.has(title.key), saved: title.saved || guardadas.has(title.key) } : title)),
    [fuera, vistas, guardadas],
  );
  const sostener = useCallback<AlSostener>((title) => setViendo({ title, enRuta: false }), []);
  const sostenerEnRuta = useCallback<AlSostener>((title) => setViendo({ title, enRuta: true }), []);
  const cerrar = () => setViendo(null);
  const con = (work: (title: DecisionTitle) => void) => () => {
    if (!viendo) return;
    cerrar();
    work(decidir(viendo.title));
  };
  return {
    sostener,
    sostenerEnRuta,
    alDia,
    capa: viendo ? <Vistazo title={viendo.title} onClose={cerrar} onSave={con(save)} onSeen={con(seen)} onDismiss={viendo.enRuta ? undefined : con(dismiss)} /> : null,
  };
};

const DICHO: Record<DichoDeFila, string> = { mas: "Verás más así", menos: "Verás menos así", descansa: "Descansa dos semanas" };

export type Menu = { abrir: (fila: FilaVista) => void; hoja: ReactNode };

/** `onQuitar` / `onVolver`: the row leaves the page after «Menos de esto» or «Descansar», and comes back with «Deshacer». */
export const useMenu = ({ onQuitar, onVolver }: { onQuitar?: (key: string) => void; onVolver?: (key: string) => void } = {}): Menu => {
  const [fila, setFila] = useState<FilaVista | null>(null);
  const abrir = useCallback((next: FilaVista) => setFila(next), []);

  const decir = async (de: FilaVista, dicho: DichoDeFila) => {
    setFila(null);
    const sale = dicho !== "mas";
    if (sale) onQuitar?.(de.key);
    const result = await decirDeFila(de.key, dicho).catch(() => null);
    if (!result?.ok) {
      if (sale) onVolver?.(de.key);
      showActionError({ title: TOAST_COPY.couldNotSave, description: result?.error ?? TOAST_COPY.connectionLostDetail });
      return;
    }
    showToast({
      title: DICHO[dicho],
      description: de.title,
      action: {
        label: "Deshacer",
        onClick: async () => {
          if (sale) onVolver?.(de.key);
          const undone = await decirDeFila(de.key, dicho, true).catch(() => null);
          if (undone?.ok) return;
          if (sale) onQuitar?.(de.key);
          showActionError({ title: TOAST_COPY.couldNotUndo, description: TOAST_COPY.retryHint });
        },
      },
    });
  };

  const guardar = async (de: FilaVista) => {
    setFila(null);
    const result = await guardarFilaComoLista(de.key).catch(() => null);
    if (!result?.ok) {
      showActionError({ title: TOAST_COPY.couldNotSave, description: result?.error ?? TOAST_COPY.connectionLostDetail });
      return;
    }
    showToast({
      title: "Guardada en Listas",
      description: result.name,
      action: {
        label: "Deshacer",
        onClick: async () => {
          try {
            await deleteList(result.listId);
          } catch {
            showActionError({ title: TOAST_COPY.couldNotUndo, description: TOAST_COPY.retryHint });
          }
        },
      },
    });
  };

  return { abrir, hoja: <MenuFila fila={fila} onClose={() => setFila(null)} onDecir={(de, dicho) => void decir(de, dicho)} onGuardar={(de) => void guardar(de)} /> };
};
