"use client";

import { useState, useTransition } from "react";
import { setJuegosPush } from "@/app/actions/juegos";
import { JuegosIcon } from "@/components/juegos/JuegosIcon";
import { ProfileRow } from "@/components/profile/ProfileRows";
import { ProfileSwitch } from "@/components/profile/ProfileSwitch";
import { showActionError } from "@/lib/toast-alerts";

/**
 * Perfil «Avisos de Extras» (FIL-I50-5): the weekly tanda and a new game, at most one a week plus
 * one per launch. Its own switch: turning it off leaves «Avisos de Quiero ver» as it is. It only
 * reaches devices where «Avisos» are on.
 */
export const JuegosPushToggle = ({ initial }: { initial: boolean }) => {
  const [on, setOn] = useState(initial);
  const [isPending, startTransition] = useTransition();
  const toggle = () => {
    const next = !on;
    setOn(next);
    startTransition(async () => {
      try {
        await setJuegosPush(next);
      } catch {
        setOn(!next);
        showActionError({ title: "No se pudo guardar", description: "Revisa tu conexión." });
      }
    });
  };
  return (
    <ProfileRow
      icon={<JuegosIcon />}
      label="Avisos de Extras"
      hint="Tu tanda de la semana · Lo nuevo en Extras"
      control={<ProfileSwitch on={on} disabled={isPending} onClick={toggle} label="Avisarme de la tanda de la semana y de lo nuevo en Extras" />}
    />
  );
};
