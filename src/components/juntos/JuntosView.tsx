"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useOptimistic, useTransition, type ReactNode } from "react";
import { SAVE_OFFLINE } from "@/lib/action-answer";
import { cn } from "@/lib/cn";
import { showToast } from "@/lib/toast";
import { juntosHref, togglePerson, type JuntosFilter, type JuntosState } from "./view";

type View = {
  state: JuntosState;
  pending: boolean;
  toggle: (personId: string) => void;
  filterBy: (filter: JuntosFilter) => void;
};

const Context = createContext<View | null>(null);

export const useJuntosView = () => {
  const view = useContext(Context);
  if (!view) throw new Error("useJuntosView needs JuntosView");
  return view;
};

/**
 * FIL-141 · people and filters of «Qué vemos juntos»: the address still carries them (replace, no
 * scroll), but what was tapped shows at once, and a second tap counts on top of the first.
 */
export const JuntosView = ({
  listId,
  candidates,
  current,
  className,
  children,
}: {
  listId: string;
  candidates: readonly string[];
  current: JuntosState;
  className?: string;
  children: ReactNode;
}) => {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [state, setState] = useOptimistic<JuntosState>(current);

  const show = (next: JuntosState) => {
    if (!navigator.onLine) {
      showToast({ title: "Sin conexión", description: SAVE_OFFLINE.replace("Sin conexión. ", ""), variant: "error" });
      return;
    }
    start(() => {
      setState(next);
      router.replace(juntosHref(listId, next), { scroll: false });
    });
  };

  return (
    <Context.Provider
      value={{
        state,
        pending,
        toggle: (personId) => show({ ...state, watching: togglePerson(state.watching, personId, candidates) }),
        filterBy: (filter) => show({ ...state, filter }),
      }}
    >
      <div className={className}>{children}</div>
    </Context.Provider>
  );
};

/** The answer, dimmed while the one just asked for is on its way. */
export const JuntosResults = ({ className, children }: { className?: string; children: ReactNode }) => {
  const { pending } = useJuntosView();
  return (
    <div aria-busy={pending || undefined} className={cn(className, pending && "vj-espera")}>
      {children}
    </div>
  );
};
