"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { entrarASala, jugarEnSala, mandarEnSala, salirDeSala } from "@/app/sala/actions";
import type { Respuesta } from "@/lib/juegos/sala/contrato";
import type { Foto, Orden } from "@/lib/juegos/sala/core";

/**
 * One screen of a game room (FIL-107): asks the server what it should show about once a second
 * and sends this screen's moves. A phone keeps the token of its seat in this browser, under the
 * room's code, so a reload or a lost signal comes back to the same seat.
 */

const RITMO_JUEGO = 1000;
const RITMO_SALA = 1600;
const RITMO_LENTO = 5000;
/** A question nobody answers is dropped after this long and asked again: one lost on the way must not stop the screen. */
const LIMITE = 8000;

/** What did not go out for lack of a signal. */
export const SIN_ENVIO = "No se pudo enviar. Revisa tu conexión e intenta de nuevo.";
/** How long that message stays once the room is updating again. */
const AVISO_MS = 3000;

const llave = (clave: string) => `filmia:sala:${clave}`;

const guardado = (clave: string) => {
  try {
    return window.localStorage.getItem(llave(clave));
  } catch {
    return null;
  }
};

const guarda = (clave: string, token: string | null) => {
  try {
    if (token) window.localStorage.setItem(llave(clave), token);
    else window.localStorage.removeItem(llave(clave));
  } catch {
    // Private mode: the seat lasts while this page is open.
  }
};

export type Sala = {
  foto: Foto | null;
  /** The room is gone or closed. */
  error: string | null;
  /** Several requests in a row failed: the screen may be behind. */
  sinRed: boolean;
  /** Whoever runs the room took this phone's seat away. */
  sacada: boolean;
  /** The server's clock, in milliseconds. */
  ahora: () => number;
  entrar: (nombre: string, critter: number) => Promise<Respuesta>;
  salir: () => Promise<void>;
  jugar: (accion: unknown) => Promise<Respuesta>;
  mandar: (orden: Orden) => Promise<Respuesta>;
};

export const useSala = (clave: string, modo: "pantalla" | "telefono"): Sala => {
  const [foto, setFoto] = useState<Foto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sinRed, setSinRed] = useState(false);
  const [sacada, setSacada] = useState(false);
  const token = useRef<string | null>(modo === "telefono" ? guardado(clave) : null);
  const desfase = useRef(0);
  const mejorViaje = useRef(Number.POSITIVE_INFINITY);
  const actual = useRef<Foto | null>(null);
  const pide = useRef<() => void>(() => {});

  /**
   * Answers may arrive out of order: only a newer one replaces what is on screen. `con` is the
   * token the request went out with: an answer asked as somebody else (before coming in, or
   * before leaving) says nothing about who this phone is now, and is dropped.
   */
  const recibe = useCallback(
    (nueva: Foto, con: string | null) => {
      if (modo === "telefono" && con !== token.current) return;
      const antes = actual.current;
      if (antes && (nueva.version < antes.version || (nueva.version === antes.version && nueva.ahora < antes.ahora))) return;
      actual.current = nueva;
      setFoto(nueva);
      setError(null);
      // The seat is gone (the organizer took it out, or the room started over): back to the door.
      if (modo === "telefono" && token.current && nueva.yo == null) {
        token.current = null;
        guarda(clave, null);
        // Said only to whoever was sitting here: a seat kept from another night is not news.
        if (antes?.yo != null) setSacada(true);
      }
    },
    [clave, modo],
  );

  useEffect(() => {
    let vivo = true;
    let espera: ReturnType<typeof setTimeout> | undefined;
    let fallos = 0;
    let enCurso = false;

    const pregunta = async () => {
      if (!vivo || enCurso) return;
      enCurso = true;
      clearTimeout(espera);
      let ritmo = RITMO_SALA;
      const corte = new AbortController();
      const limite = setTimeout(() => corte.abort(), LIMITE);
      try {
        const salida = Date.now();
        const con = token.current;
        const respuesta = await fetch(`/sala/${clave}/estado${modo === "pantalla" ? "?como=pantalla" : ""}`, {
          cache: "no-store",
          headers: con ? { "x-butaca": con } : undefined,
          signal: corte.signal,
        });
        const llegada = Date.now();
        const cuerpo = (await respuesta.json()) as { ok: true; foto: Foto } | { ok: false; error: string };
        if (!vivo) return;
        fallos = 0;
        setSinRed(false);
        if (cuerpo.ok) {
          // The answer with the shortest trip gives the best reading of the server's clock.
          const viaje = llegada - salida;
          if (viaje <= mejorViaje.current + 80) {
            mejorViaje.current = Math.min(mejorViaje.current, viaje);
            desfase.current = cuerpo.foto.ahora - (salida + llegada) / 2;
          }
          recibe(cuerpo.foto, con);
          ritmo = cuerpo.foto.fase === "juego" ? RITMO_JUEGO : RITMO_SALA;
        } else if (modo === "pantalla" || con === token.current) {
          actual.current = null;
          setFoto(null);
          setError(cuerpo.error);
          ritmo = RITMO_LENTO;
        }
      } catch {
        fallos += 1;
        if (fallos >= 3) setSinRed(true);
        ritmo = Math.min(RITMO_LENTO, RITMO_SALA * fallos);
      } finally {
        clearTimeout(limite);
        enCurso = false;
        if (vivo) espera = setTimeout(pregunta, document.hidden ? RITMO_LENTO : ritmo);
      }
    };

    pide.current = () => void pregunta();
    const alVolver = () => {
      if (!document.hidden) void pregunta();
    };
    document.addEventListener("visibilitychange", alVolver);
    void pregunta();
    return () => {
      vivo = false;
      clearTimeout(espera);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [clave, modo, recibe]);

  const ahora = useCallback(() => Date.now() + desfase.current, []);

  // When the step's clock runs out, ask at once: whoever asks first moves the game on.
  const hasta = (foto?.vista as { reloj?: { hasta: number } | null } | null)?.reloj?.hasta ?? null;
  useEffect(() => {
    if (hasta == null) return;
    const falta = hasta - ahora();
    const alarma = setTimeout(() => pide.current(), Math.max(0, falta) + 60);
    return () => clearTimeout(alarma);
  }, [hasta, ahora]);

  const conFoto = useCallback(
    (respuesta: { ok: true; foto: Foto } | { ok: false; error: string }, con: string | null): Respuesta => {
      if (!respuesta.ok) return respuesta;
      recibe(respuesta.foto, con);
      return { ok: true };
    },
    [recibe],
  );

  const intenta = useCallback(async (envio: () => Promise<Respuesta>): Promise<Respuesta> => {
    try {
      return await envio();
    } catch {
      return { ok: false, error: SIN_ENVIO };
    }
  }, []);

  const entrar = useCallback(
    (nombre: string, critter: number) =>
      intenta(async () => {
        const respuesta = await entrarASala(clave, { nombre, critter });
        if (!respuesta.ok) return respuesta;
        token.current = respuesta.token;
        guarda(clave, respuesta.token);
        setSacada(false);
        // What is on screen was asked without a seat: the answer that brings one always replaces it.
        actual.current = null;
        return conFoto(respuesta, respuesta.token);
      }),
    [clave, conFoto, intenta],
  );

  const salir = useCallback(async () => {
    const mio = token.current;
    token.current = null;
    guarda(clave, null);
    actual.current = null;
    if (mio) await salirDeSala(clave, mio).catch(() => null);
    pide.current();
  }, [clave]);

  const jugar = useCallback(
    (accion: unknown) =>
      intenta(async () => {
        const con = token.current;
        return con ? conFoto(await jugarEnSala(clave, con, accion), con) : { ok: false, error: "Ya no estás en esta sala." };
      }),
    [clave, conFoto, intenta],
  );

  const mandar = useCallback(
    (orden: Orden) =>
      intenta(async () => {
        const con = modo === "pantalla" ? null : token.current;
        return conFoto(await mandarEnSala(clave, con, orden), con);
      }),
    [clave, conFoto, intenta, modo],
  );

  return { foto, error, sinRed, sacada, ahora, entrar, salir, jugar, mandar };
};

/** The seconds left on a clock, counted on the server's time; refreshed four times a second. */
export const useFalta = (reloj: { hasta: number; total: number } | null | undefined, ahora: () => number) => {
  const [, pulso] = useState(0);
  useEffect(() => {
    if (!reloj) return;
    const cada = setInterval(() => pulso((n) => n + 1), 250);
    return () => clearInterval(cada);
  }, [reloj]);
  if (!reloj) return null;
  const ms = Math.max(0, reloj.hasta - ahora());
  return { segundos: Math.ceil(ms / 1000), parte: reloj.total > 0 ? Math.min(1, ms / reloj.total) : 0 };
};

/**
 * Why the last play did not count. The one about the signal leaves by itself a moment after the
 * room answers again (`latido` is a new object on every answer); the others stay until the next play.
 */
export const useAviso = (latido: unknown) => {
  const [aviso, setAviso] = useState<{ texto: string; en: unknown } | null>(null);
  const volvio = aviso != null && aviso.texto === SIN_ENVIO && aviso.en !== latido;
  useEffect(() => {
    if (!volvio) return;
    const quita = setTimeout(() => setAviso(null), AVISO_MS);
    return () => clearTimeout(quita);
  }, [volvio]);
  return [aviso?.texto ?? null, (texto: string | null) => setAviso(texto == null ? null : { texto, en: latido })] as const;
};
