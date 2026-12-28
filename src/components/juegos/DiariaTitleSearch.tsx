"use client";

import { useEffect, useId, useRef, useState } from "react";
import { searchTmdbDiscover } from "@/app/actions/metadata";
import { Ic } from "@/components/juegos/piezas/Ic";
import type { TitleGuess } from "@/lib/juegos/diarias/core";

type Hit = { tmdbId: number; name: string; year: number | null };

const DEBOUNCE_MS = 320;

/**
 * The answer box of the diarias (FIL-I54): the app's title search (`searchTmdbDiscover`, the same
 * one Buscar uses), movies only, as text. No posters in the list: in Detalle they would give the
 * answer away. Picking a row sends the guess; the server judges it.
 */
export const DiariaTitleSearch = ({
  placeholder,
  disabled = false,
  onPick,
  label = "Nombre de la película",
}: {
  placeholder: string;
  disabled?: boolean;
  onPick: (guess: TitleGuess) => void;
  label?: string;
}) => {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "empty">("idle");
  const seq = useRef(0);

  useEffect(() => {
    const words = query.trim();
    const mine = ++seq.current;
    if (words.length < 2) {
      return;
    }
    const timer = window.setTimeout(() => {
      setStatus("loading");
      searchTmdbDiscover(words)
        .then((answer) => {
          if (mine !== seq.current) return;
          const movies = answer.results.filter((hit) => hit.kind === "MOVIE").slice(0, 6);
          setHits(movies.map((hit) => ({ tmdbId: hit.tmdbId, name: hit.name, year: hit.year })));
          setStatus(answer.error ? "error" : movies.length === 0 ? "empty" : "idle");
        })
        .catch(() => {
          if (mine === seq.current) setStatus("error");
        });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  const pick = (hit: Hit) => {
    // What was typed stays until the answer is in: a new step remounts the field, a failed one finds it as it was.
    onPick({ tmdbId: hit.tmdbId, name: hit.name });
  };

  const showList = query.trim().length >= 2 && hits.length > 0 && !disabled;

  const words = query.trim().length >= 2;

  return (
    <div className="jg-buscador" data-diaria="buscador" data-abierto={words ? "true" : undefined}>
      <label>
        <Ic name="busca" size={22} />
        <span className="sr-only">{label}</span>
        <input
          type="search"
          value={query}
          disabled={disabled}
          onChange={(event) => {
            const value = event.target.value;
            setQuery(value);
            if (value.trim().length < 2) {
              setHits([]);
              setStatus("idle");
            }
          }}
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="search"
          aria-controls={listId}
        />
      </label>
      {showList ? (
        <ul id={listId} aria-label="Resultados">
          {hits.map((hit) => (
            <li key={hit.tmdbId}>
              <button type="button" disabled={disabled} onClick={() => pick(hit)}>
                <b>{hit.name}</b>
                {hit.year ? <span className="jg-num">{hit.year}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {words && status === "loading" && hits.length === 0 ? <p>Buscando…</p> : null}
      {words && status === "empty" ? <p>No encontramos esa película.</p> : null}
      {status === "error" ? <p>La búsqueda no respondió. Intenta otra vez.</p> : null}
    </div>
  );
};
