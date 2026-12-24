"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import "@/components/juegos/juegos.css";
import "@/components/juegos/cristal.css";
import "@/components/juegos/grupo/grupo.css";
import "@/components/juegos/sala/sala.css";
import { limpiaClave } from "@/lib/juegos/sala/core";

/** `/sala` without a code: whoever did not scan the QR writes the four letters on the shared screen. */
export const SalaClave = () => {
  const router = useRouter();
  const [clave, setClave] = useState("");
  const lista = limpiaClave(clave);

  const envia = (evento: FormEvent) => {
    evento.preventDefault();
    if (lista) router.push(`/sala/${lista}`);
  };

  return (
    <div className="jg jg-sala sl cr" data-forma="tel" data-sala="telefono">
      <div className="sl-tel">
        <header className="sl-cabeza cr-tarjeta">
          <strong>Filmia</strong>
        </header>
        <form className="sl-cuerpo cr-entra" onSubmit={envia}>
          <h2 className="jg-sf">¿Cuál es la clave?</h2>
          <p>Son las cuatro letras que salen en la pantalla que comparten.</p>
          <input
            className="sl-ta cr-campo sl-clave-campo"
            aria-label="Clave de la sala"
            // The only thing to do on this page: ready to type.
            autoFocus
            value={clave}
            maxLength={4}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            onChange={(evento) => setClave(evento.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 4))}
          />
          <div className="sl-crece" />
          <button type="submit" className="cr-bt cr-ancho" disabled={!lista}>
            Entrar
          </button>
        </form>
      </div>
    </div>
  );
};
