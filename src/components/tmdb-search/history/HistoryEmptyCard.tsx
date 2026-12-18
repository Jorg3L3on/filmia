"use client";

/**
 * The one card a new account sees in place of «Tu historial» (FIL-I81-4): nothing opened and
 * nothing watched yet. It says what will show up here, so the empty top of Buscar reads as a
 * promise and not as a broken page.
 */
export const HistoryEmptyCard = () => (
  <section
    data-history="vacio"
    id="buscar-historial-vacio"
    aria-labelledby="buscar-historial-vacio-titulo"
    className="relative overflow-hidden rounded-2xl border border-white/10 bg-surface/70 p-5 sm:p-6"
  >
    <div className="pointer-events-none absolute -right-6 -top-6 flex gap-1.5 opacity-40" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className="block h-24 w-16 rounded-lg border border-white/15 bg-white/[0.04]"
          style={{ transform: `rotate(${(index - 1) * 8}deg) translateY(${index === 1 ? -6 : 0}px)` }}
        />
      ))}
    </div>
    <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-mist">Tu historial</p>
    <h2 id="buscar-historial-vacio-titulo" className="mt-2 max-w-[18rem] font-serif text-xl text-paper sm:max-w-none">
      Aquí aparecerá lo que vayas viendo
    </h2>
    <p className="mt-2 max-w-md text-sm leading-relaxed text-fog">
      Las fichas que abras, las personas que busques y lo último que marques como visto en tu Diario.
      Escribe un título o un director para empezar.
    </p>
  </section>
);
