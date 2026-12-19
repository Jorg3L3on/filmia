import Link from "next/link";

/** «Ver juntos» as the first card of Extras (FIL-I88-2): one tap opens the room flow. */
export const VerJuntosCard = () => (
  <Link
    href="/ver-juntos"
    data-ver-juntos-entry="extras"
    className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-white/[0.03] px-4 py-4 transition-colors hover:bg-white/[0.06]"
  >
    <span className="min-w-0">
      <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Con alguien más</span>
      <span className="block font-serif text-xl font-semibold leading-tight text-paper">Ver juntos</span>
      <span className="block text-sm text-fog">Invita con un enlace y deslicen sí o no hasta coincidir.</span>
    </span>
    <span className="shrink-0 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink">Crear una sala</span>
  </Link>
);
