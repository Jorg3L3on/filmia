export type JuntosFilter = "todas" | "lista" | "nuevas";

/** What «Qué vemos juntos» is showing: who watches, which films, and whether any platform goes. */
export type JuntosState = { watching: readonly string[]; filter: JuntosFilter; anyPlatform: boolean };

export const JUNTOS_FILTERS: { value: JuntosFilter; label: string }[] = [
  { value: "todas", label: "Todas" },
  { value: "lista", label: "De la lista" },
  { value: "nuevas", label: "Nuevas" },
];

export const juntosHref = (listId: string, { watching, filter, anyPlatform }: JuntosState) => {
  const params = new URLSearchParams();
  params.set("ven", watching.join(","));
  if (filter !== "todas") {
    params.set("filtro", filter);
  }
  if (anyPlatform) {
    params.set("plataformas", "todas");
  }
  return `/listas/${listId}/juntos?${params.toString()}`;
};

/** Adds or takes out one person, in the order of Miembros so the address does not depend on the taps. */
export const togglePerson = (watching: readonly string[], personId: string, candidates: readonly string[]): string[] => {
  const next = watching.includes(personId) ? watching.filter((id) => id !== personId) : [...watching, personId];
  // Nobody at all is not a view: the last person stays.
  return next.length === 0 ? [...watching] : candidates.filter((id) => next.includes(id));
};
