import { ParaTiRoom } from "@/components/para-ti/ParaTiRoom";

/**
 * Para ti while the page loads (FIL-I66): the real eyebrow and «Para ti hoy.» heading, today's pick
 * and the request field as blocks, so the heading does not move when the page lands.
 */
export default function Loading() {
  return (
    <ParaTiRoom>
      <div className="sesion mx-auto w-full max-w-3xl" aria-busy="true" aria-label="Cargando Para ti">
        <div className="pide-inicio">
          <header className="avatar-room">
            <p className="para-ti-eyebrow">Para ti</p>
            <p className="sesion-title" aria-hidden="true">
              Para ti hoy.
            </p>
          </header>
          <div className="sesion-hero h-[180px] animate-pulse" aria-hidden="true" data-skeleton="pick" />
          <div className="sesion-input h-12 animate-pulse" aria-hidden="true" data-skeleton="ask" />
        </div>
      </div>
    </ParaTiRoom>
  );
}
