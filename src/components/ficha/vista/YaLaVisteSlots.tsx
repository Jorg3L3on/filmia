import { Suspense, type ReactNode } from "react";
import { sectionTitleClass } from "@/components/ficha/section-title";
import { YA_LA_VISTE_SECTIONS } from "@/lib/ficha-vista";

/** Empty slots of the watched-film ficha; the next steps of FIL-I95 fill them one by one. */
/** `filled` replaces the empty slot of a section by id; a filled one that renders nothing leaves no slot. */
export const YaLaVisteSlots = ({
  filled = {},
}: {
  filled?: Partial<Record<string, ReactNode>>;
}) => (
  <div
    className="ficha-ya-la-viste space-y-6"
    data-ficha-vista
    data-testid="ya-la-viste"
  >
    {YA_LA_VISTE_SECTIONS.map((section) =>
      filled[section.id] !== undefined ? (
        <Suspense key={section.id} fallback={null}>
          {filled[section.id]}
        </Suspense>
      ) : (
        <section
          key={section.id}
          id={section.id}
          aria-labelledby={`${section.id}-h`}
          className="space-y-2"
        >
          <h2 id={`${section.id}-h`} className={sectionTitleClass}>
            {section.label}
          </h2>
          <div
            className="h-12 rounded-2xl border border-dashed border-paper/15"
            aria-hidden="true"
          />
        </section>
      ),
    )}
  </div>
);
