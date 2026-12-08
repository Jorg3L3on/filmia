import Link from "next/link";
import { SCREENS } from "@/lib/ver-juntos/core";

/** Frame of the empty screens of the room for two (FIL-I68 skeleton). */
export default function VerJuntosLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-8">
      <nav aria-label="Pantallas de Ver juntos" className="flex flex-wrap gap-2 text-xs">
        {SCREENS.map((screen) => (
          <Link key={screen.key} href={screen.path} className="rounded-full border px-3 py-1.5">
            {screen.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
