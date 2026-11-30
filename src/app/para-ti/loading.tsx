import { ParaTiRoom } from "@/components/para-ti/ParaTiRoom";

/**
 * La lectura while the person's candidates load (FIL-I65-5): the real eyebrow and heading, the
 * context chips, three bet cards and the question as blocks, so nothing moves when it lands.
 */
export default function Loading() {
  return (
    <ParaTiRoom antojo={null}>
      <div className="sesion mx-auto w-full max-w-3xl" aria-busy="true" aria-label="Cargando tus apuestas">
        <div className="sesion-lectura">
          <header className="avatar-room">
            <p className="para-ti-eyebrow">Para ti</p>
            <p className="sesion-title" aria-hidden="true">
              Tres apuestas para empezar.
            </p>
          </header>
          <div className="sesion-chips" aria-hidden="true">
            {[0, 1, 2].map((at) => (
              <span key={at} className="sesion-pill w-28 animate-pulse" />
            ))}
          </div>
          <ol className="sesion-bets" aria-hidden="true">
            {[0, 1, 2].map((at) => (
              <li key={at} className="sesion-bet">
                <span className="sesion-bet-button block h-[104px] animate-pulse md:h-[340px]" data-skeleton="bet" />
              </li>
            ))}
          </ol>
          <div className="sesion-question h-56 animate-pulse" aria-hidden="true" />
        </div>
      </div>
    </ParaTiRoom>
  );
}
