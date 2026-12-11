import type { GrupoTimer as Seconds } from "@/lib/juegos/grupo/core";

/**
 * The clock of a play in Mayor o menor en grupo (FIL-IDEA34): a ring under the pot orb that empties
 * in the chosen seconds. Skeleton: it draws a full, still ring and nothing counts yet. The countdown,
 * the red last seconds and the timeout come in the next steps. Renders nothing for «Sin tiempo».
 */
export const GrupoTimer = ({ seconds, paused = false }: { seconds: Seconds; paused?: boolean }) => {
  if (seconds === 0) return null;
  return (
    <div className="grupo-timer" role="timer" aria-label={`${seconds} segundos por jugada`} data-grupo="timer" data-paused={paused ? "true" : undefined}>
      <svg viewBox="0 0 48 48" className="size-12" aria-hidden>
        <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" strokeOpacity={0.2} strokeWidth="3" />
        <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" strokeWidth="3" />
      </svg>
      <b>{seconds}</b>
    </div>
  );
};
