"use client";

import { useCallback, useEffect, useReducer, useState } from "react";
import { startGrupoPartida } from "@/app/extras/mayor-o-menor/grupo/actions";
import { GrupoPodium } from "@/components/juegos/grupo/GrupoPodium";
import { GrupoReglas } from "@/components/juegos/grupo/GrupoReglas";
import { GrupoSetupScreen } from "@/components/juegos/grupo/GrupoSetup";
import { GrupoAjustes } from "@/components/juegos/grupo/GrupoAjustes";
import { GrupoTable } from "@/components/juegos/grupo/GrupoTable";
import { useForma } from "@/components/juegos/grupo/forma";
import { useCampoALaVista, useTeclado } from "@/components/juegos/sala/useTeclado";
import "@/components/juegos/juegos.css";
import "@/components/juegos/grupo/grupo.css";
import {
  critterOf,
  GRUPO_CATEGORY_IDS,
  GRUPO_DEFAULT_CATEGORY_IDS,
  GRUPO_GROUP_KEY,
  GRUPO_MEMORY_KEY,
  GRUPO_RULES_KEY,
  GRUPO_STORAGE_KEY,
  GRUPO_TIMER_DEFAULT,
  isGrupoTimer,
  grupoReducer,
  isGrupoCategory,
  isGrupoFame,
  isGrupoLength,
  isGrupoMode,
  isGrupoTeam,
  parseMemory,
  parseStoredPartida,
  rememberShown,
  settleCritters,
  splitNames,
  type GrupoAction,
  type GrupoSetup,
  type GrupoState,
} from "@/lib/juegos/grupo/core";

/**
 * Mayor o menor en grupo (FIL-I70): setup → table → podium on one screen. The partida is saved in
 * this browser after every change, so a reload or a locked phone picks it up where it was; the
 * group and its choices are remembered for the next night, and so are the films the last partidas
 * showed, so the next one deals others (FIL-101).
 */

const DEFAULT_SETUP: GrupoSetup = { names: [], categories: [...GRUPO_DEFAULT_CATEGORY_IDS], length: "corta", fame: "todos", mode: "bote", timer: GRUPO_TIMER_DEFAULT };

const readGroup = (): { setup: GrupoSetup; remembered: boolean } => {
  try {
    const raw = JSON.parse(localStorage.getItem(GRUPO_GROUP_KEY) ?? "null") as Partial<GrupoSetup> | null;
    if (!raw) return { setup: DEFAULT_SETUP, remembered: false };
    const names = Array.isArray(raw.names) ? splitNames(raw.names.filter((name) => typeof name === "string").join("\n")) : [];
    const categories = Array.isArray(raw.categories) ? GRUPO_CATEGORY_IDS.filter((id) => raw.categories!.includes(id) && isGrupoCategory(id)) : [];
    return {
      setup: {
        names,
        categories: categories.length > 0 ? categories : DEFAULT_SETUP.categories,
        length: isGrupoLength(raw.length) ? raw.length : DEFAULT_SETUP.length,
        fame: isGrupoFame(raw.fame) ? raw.fame : DEFAULT_SETUP.fame,
        mode: isGrupoMode(raw.mode) ? raw.mode : DEFAULT_SETUP.mode,
        timer: isGrupoTimer(raw.timer) ? raw.timer : GRUPO_TIMER_DEFAULT,
        teams: Array.isArray(raw.teams) && raw.teams.length === names.length && raw.teams.every(isGrupoTeam) ? raw.teams : undefined,
        critters: settleCritters(names.length, raw.critters),
      },
      // Names kept while the table was being set may not have a mode yet: then the game suggests one.
      remembered: names.length > 0 && isGrupoMode(raw.mode),
    };
  } catch {
    return { setup: DEFAULT_SETUP, remembered: false };
  }
};

const readMemory = () => {
  try {
    return parseMemory(localStorage.getItem(GRUPO_MEMORY_KEY));
  } catch {
    return [];
  }
};

const saveGroup = (setup: Partial<GrupoSetup>) => {
  try {
    localStorage.setItem(GRUPO_GROUP_KEY, JSON.stringify(setup));
  } catch {
    // Not remembering the group is fine.
  }
};

type Holder = { state: GrupoState | null };
type HolderAction = { type: "load"; state: GrupoState | null } | GrupoAction;

const holderReducer = (holder: Holder, action: HolderAction): Holder => {
  if (action.type === "load") return { state: action.state };
  return holder.state ? { state: grupoReducer(holder.state, action) } : holder;
};

/** The people of a partida as a setup: names, monstruitos and teams, in their order. */
const groupOf = (state: GrupoState) => ({
  names: state.players.map((player) => player.name),
  critters: state.players.map((player) => critterOf(state.players, player)),
  mode: state.mode,
  teams: state.mode === "equipos" ? state.players.map((player) => player.team ?? "naranja") : undefined,
});

export const GrupoApp = () => {
  const forma = useForma();
  // Rendered only in the browser (see GrupoLoader), so storage can be read on the first render.
  const [holder, dispatch] = useReducer(holderReducer, null, (): Holder => ({ state: parseStoredPartida(localStorage.getItem(GRUPO_STORAGE_KEY)) }));
  const [group, setGroup] = useState(readGroup);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gear, setGear] = useState(false);
  /** «Cómo se juega», by itself before the first partida in this browser. */
  const [rules, setRules] = useState(false);
  const state = holder.state;
  const medida = useTeclado();
  useCampoALaVista(state ? null : medida);
  const escribe = !state && medida?.teclado;
  /** The partida that ended before this page opened: its podium shows without the reveal. */
  const [endedBefore] = useState(() => (state?.phase === "end" ? state.id : null));

  useEffect(() => {
    try {
      if (state) localStorage.setItem(GRUPO_STORAGE_KEY, JSON.stringify(state));
      else localStorage.removeItem(GRUPO_STORAGE_KEY);
    } catch {
      // A full or blocked storage only loses the reload safety net.
    }
  }, [state]);

  const partidaId = state?.id;
  const shown = state?.shown;
  useEffect(() => {
    if (!partidaId || !shown?.length) return;
    try {
      const memory = parseMemory(localStorage.getItem(GRUPO_MEMORY_KEY));
      localStorage.setItem(GRUPO_MEMORY_KEY, JSON.stringify(rememberShown(memory, { id: partidaId, shown })));
    } catch {
      // Without storage the next partida may repeat films.
    }
  }, [partidaId, shown]);

  const start = useCallback(async (setup: GrupoSetup) => {
    setStarting(true);
    setError(null);
    try {
      const outcome = await startGrupoPartida({ ...setup, memory: readMemory() });
      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }
      saveGroup(setup);
      setGroup({ setup, remembered: true });
      setGear(false);
      dispatch({ type: "load", state: outcome.state });
      try {
        setRules(localStorage.getItem(GRUPO_RULES_KEY) == null);
      } catch {
        // Without storage the rules stay in the gear.
      }
    } catch {
      setError("No pudimos armar la partida. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setStarting(false);
    }
  }, []);

  const again = () => {
    if (!state) return;
    void start({
      ...group.setup,
      ...groupOf(state),
      categories: state.categories,
      length: state.length,
      fame: state.fame,
      timer: state.timer,
    });
  };

  const newGroup = () => {
    if (state) {
      setGroup({
        setup: { ...group.setup, ...groupOf(state) },
        remembered: true,
      });
    }
    setGear(false);
    dispatch({ type: "load", state: null });
  };

  const closeRules = () => {
    setRules(false);
    try {
      localStorage.setItem(GRUPO_RULES_KEY, "1");
    } catch {
      // They will show once more next time.
    }
  };

  return (
    <div
      className="jg jg-sala"
      data-forma={state ? forma : "montaje"}
      data-teclado={escribe ? "" : undefined}
      // The setup is the one screen where names are written: it takes what the keyboard leaves.
      style={escribe ? { top: medida!.corrido, bottom: "auto", height: medida!.alto } : undefined}
    >
      {!state ? (
        <GrupoSetupScreen key={group.setup.names.join("|")} initial={group.setup} remembered={group.remembered} starting={starting} error={error} onStart={(setup) => void start(setup)} onChange={saveGroup} />
      ) : state.phase === "end" ? (
        <>
          <GrupoPodium key={state.id} state={state} forma={forma} fresh={state.id !== endedBefore} onGear={() => setGear(true)} onAgain={again} onNewGroup={newGroup} starting={starting} />
          {gear ? <GrupoAjustes state={state} dispatch={dispatch} onClose={() => setGear(false)} /> : null}
        </>
      ) : (
        <>
          <GrupoTable state={state} dispatch={dispatch} forma={forma} />
          {rules ? <GrupoReglas state={state} first onClose={closeRules} /> : null}
        </>
      )}
    </div>
  );
};
