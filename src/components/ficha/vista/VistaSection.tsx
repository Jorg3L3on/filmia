import type { ReactNode } from "react";
import { YA_LA_VISTE_SECTIONS } from "@/lib/ficha-vista";

/** The titled section of a filled slot of the watched-film ficha. */
export const VistaSection = ({
  id,
  children,
}: {
  id: (typeof YA_LA_VISTE_SECTIONS)[number]["id"];
  children: ReactNode;
}) => {
  const section = YA_LA_VISTE_SECTIONS.find((item) => item.id === id)!;
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="space-y-2">
      <h2 id={`${id}-h`} className="font-serif text-lg text-paper">
        {section.label}
      </h2>
      {children}
    </section>
  );
};
