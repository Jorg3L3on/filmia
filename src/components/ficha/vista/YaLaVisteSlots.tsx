import type { ReactNode } from "react";
import { YA_LA_VISTE_SECTIONS } from "@/lib/ficha-vista";

/** Empty slots of the watched-film ficha; the next steps of FIL-I95 fill them one by one. */
export const YaLaVisteSlots = ({ filled = {} }: { filled?: Partial<Record<string, ReactNode>> }) => (
  <div className="ficha-ya-la-viste space-y-6" data-ficha-vista data-testid="ya-la-viste">
    {YA_LA_VISTE_SECTIONS.map((section) =>
      section.id in filled ? (
        <div key={section.id}>{filled[section.id]}</div>
      ) : (
      <section key={section.id} id={section.id} aria-labelledby={`${section.id}-h`} className="space-y-2">
        <h2 id={`${section.id}-h`} className="font-serif text-lg text-paper">
          {section.label}
        </h2>
        <div className="h-12 rounded-2xl border border-dashed border-paper/15" aria-hidden="true" />
      </section>
      ),
    )}
  </div>
);
