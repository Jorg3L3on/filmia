"use client";

import dynamic from "next/dynamic";

/** The game reads its saved partida from this browser on its first render: no server render. */
export const GrupoLoader = dynamic(() => import("@/components/juegos/grupo/GrupoApp").then((module) => module.GrupoApp), {
  ssr: false,
  loading: () => <div className="fixed inset-0 z-60 bg-[#0e1114]" aria-busy="true" />,
});
