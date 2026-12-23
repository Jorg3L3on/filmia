import { YA_LA_VISTE_SECTIONS } from "@/lib/ficha-vista";

/** Empty slots of the watched-film ficha; steps 2 to 4 of FIL-IDEA59 fill them. */
export const YaLaVisteSlots = () => (
  <div className="ficha-ya-la-viste space-y-6" data-testid="ya-la-viste">
    {YA_LA_VISTE_SECTIONS.map((section) => (
      <section key={section.id} id={section.id} aria-labelledby={`${section.id}-h`} className="space-y-2">
        <h2 id={`${section.id}-h`} className="font-serif text-lg text-paper">
          {section.label}
        </h2>
      </section>
    ))}
  </div>
);
