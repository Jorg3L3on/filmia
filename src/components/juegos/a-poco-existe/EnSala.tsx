"use client";

import { useState } from "react";
import { APocoExistePantalla } from "@/components/juegos/a-poco-existe/APocoExistePantalla";
import { APocoExisteTelefono } from "@/components/juegos/a-poco-existe/APocoExisteTelefono";
import type { ApeAction } from "@/lib/juegos/a-poco-existe/core";
import type {
  ApeVistaButaca,
  ApeVistaPantalla,
} from "@/lib/juegos/a-poco-existe/sala";
import type { PropsPantalla, PropsTelefono } from "@/lib/juegos/sala/contrato";

/**
 * «¿A poco existe?» inside a game room (FIL-121): the game's own two screens, given what the room
 * hands every game. The room already draws the monstruitos, each person's header, the clock and
 * the organizer's buttons, so here the game draws none of those (see «Inside a room» in its CSS).
 */

/** The room's clock minus this device's: the game's own countdown runs on the server's time. */
const desfase = (ahora: () => number) => ahora() - Date.now();

export const APocoExisteSalaPantalla = ({
  vista,
  ahora,
}: PropsPantalla<ApeVistaPantalla>) => (
  <APocoExistePantalla view={vista} offset={desfase(ahora)} sinElenco />
);

export const APocoExisteSalaTelefono = ({
  vista,
  ahora,
  enviar,
}: PropsTelefono<ApeVistaButaca, ApeAction>) => {
  const paso = vista.phase === "vote" || vista.phase === "reveal" ? `${vista.phase}:${vista.card.n}` : vista.phase;
  /** Why the last play was not saved, while its step is still on screen. */
  const [aviso, setAviso] = useState<{ paso: string; texto: string } | null>(null);
  return (
    <>
      <APocoExisteTelefono
        view={vista}
        offset={desfase(ahora)}
        // A play that does not count changes nothing; one that could not be saved is said below.
        send={async (action) => {
          const respuesta = await enviar(action);
          setAviso(respuesta.ok ? null : { paso, texto: respuesta.error });
          return respuesta.ok;
        }}
        sinElenco
        sinCabeza
      />
      {aviso?.paso === paso ? (
        <p className="sl-error" role="alert">
          {aviso.texto}
        </p>
      ) : null}
    </>
  );
};
