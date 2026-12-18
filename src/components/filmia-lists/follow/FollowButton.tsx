"use client";

import { useState, useTransition } from "react";
import { buttonClass } from "@/lib/ui";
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
    <span className="inline-flex flex-wrap items-center gap-3" data-part="filmia-list-follow">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={following}
        aria-label={following ? "Dejar de seguir esta lista" : "Seguir esta lista"}
        className={buttonClass({ variant: following ? "secondary" : "primary", size: "sm", pending })}
      >
        {following ? "Siguiendo ✓" : "Seguir"}
      </button>
      {following ? <span className="text-sm text-fog">Te avisamos en Listas cuando sume títulos.</span> : null}
      {error ? (
        <span role="alert" className="text-sm text-red-300">
          {error}
        </span>
      ) : null}
    </span>
  );
};
