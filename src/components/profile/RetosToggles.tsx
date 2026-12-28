"use client";

import { useState, useTransition } from "react";
import { setJuegosNotas, setRetosPush } from "@/app/actions/retos";
import { JuegosIcon } from "@/components/juegos/JuegosIcon";
import { ProfileRow } from "@/components/profile/ProfileRows";
import { ProfileSwitch } from "@/components/profile/ProfileSwitch";
import { showActionError } from "@/lib/toast-alerts";

const useSwitch = (initial: boolean, save: (next: boolean) => Promise<void>) => {
  const [on, setOn] = useState(initial);
  const [isPending, startTransition] = useTransition();
  const toggle = () => {
    const next = !on;
    setOn(next);
    startTransition(async () => {
      try {
        await save(next);
      } catch {
        setOn(!next);
        showActionError({ title: "No se pudo guardar", description: "Revisa tu conexión." });
      }
    });
  };
  return { on, isPending, toggle };
};

/**
 * Perfil «Te retaron» (FIL-I53-3): one push a day at most when someone sends a reto. Its own switch:
 * «Avisos de Extras» does not turn it off, nor the other way round. Only shown with push configured.
 */
export const RetosPushToggle = ({ initial }: { initial: boolean }) => {
  const { on, isPending, toggle } = useSwitch(initial, setRetosPush);
  return (
    <ProfileRow
      icon={<JuegosIcon />}
      label="Te retaron"
      hint="Uno al día como máximo"
      control={<ProfileSwitch on={on} disabled={isPending} onClick={toggle} label="Avisarme cuando alguien me rete" />}
    />
  );
};

/**
 * Perfil «Usar mis notas en juegos» (FIL-I53-6): off by default. On, Duelo de gustos may show the
 * person's own ratings to whom they duel, two films at a time and only after each answer.
 */
export const JuegosNotasToggle = ({ initial }: { initial: boolean }) => {
  const { on, isPending, toggle } = useSwitch(initial, setJuegosNotas);
  return (
    <ProfileRow
      icon={<JuegosIcon />}
      label="Usar mis notas en juegos"
      hint={on ? "En Duelo de gustos, al contestar" : "Apagado: nadie las ve"}
      control={<ProfileSwitch on={on} disabled={isPending} onClick={toggle} label="Permitir que Duelo de gustos use mis notas" />}
    />
  );
};
