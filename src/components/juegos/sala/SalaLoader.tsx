"use client";

import dynamic from "next/dynamic";

/** A room reads this browser (the seat's token, the address for the QR) on its first render: no server render. */
const cargando = () => <div className="fixed inset-0 z-60 bg-[#0e1114]" aria-busy="true" />;

export const SalaPantallaLoader = dynamic(() => import("@/components/juegos/sala/SalaPantalla").then((module) => module.SalaPantalla), { ssr: false, loading: cargando });

export const SalaTelefonoLoader = dynamic(() => import("@/components/juegos/sala/SalaTelefono").then((module) => module.SalaTelefono), { ssr: false, loading: cargando });
