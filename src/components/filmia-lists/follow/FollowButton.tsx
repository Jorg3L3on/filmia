"use client";

import { useState, useTransition } from "react";
import { fichaPillClass } from "@/components/filmia-lists/detail/pill";
import { cn } from "@/lib/cn";
import { setFilmiaListFollow } from "./actions";

/**
 * FIL-I82-3 · «Seguir» on a Filmia list. A followed list goes first in «De Filmia» and says when it
 * gets new titles. Tapping again («Siguiendo») stops following it.
 */
export const FollowButton = ({ slug, following: initial }: { slug: string; following: boolean }) => {
  const [following, setFollowing] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const toggle = () => {
    const next = !following;
    setError(null);
    startTransition(async () => {
      const result = await setFilmiaListFollow(slug, next);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setFollowing(result.following);
    });
  };

  return (
    <span className="inline-flex items-center gap-2" data-part="filmia-list-follow">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={following}
        aria-label={following ? "Dejar de seguir esta lista" : "Seguir esta lista"}
        title={following ? "Te avisamos en Listas cuando sume títulos. Toca para dejar de seguirla." : "Te avisamos en Listas cuando sume títulos."}
        className={fichaPillClass({ on: following, pending, className: cn("h-10 px-4", !following && "border-white/15 bg-black/30 backdrop-blur-md hover:bg-black/45") })}
      >
        {following ? (
          <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        ) : (
          <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
            <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
          </svg>
        )}
        {following ? "Siguiendo" : "Seguir"}
      </button>
      {error ? (
        <span role="alert" className="text-sm text-red-300">
          {error}
        </span>
      ) : null}
    </span>
  );
};
