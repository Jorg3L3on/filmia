import { BackDisc } from "@/components/BackDisc";
import { cn } from "@/lib/cn";
import { eyebrowClass } from "@/lib/ui";

export { BackDisc };

type PageHeaderProps = {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  /** Keep actions on the title row (compact round buttons) instead of wrapping below on mobile. */
  inlineActions?: boolean;
};

export const PageHeader = ({
  eyebrow,
  title,
  description,
  actions,
  backHref,
  backLabel = "Volver",
  inlineActions = false,
}: PageHeaderProps) => {
  return (
    <div
      className={cn(
        "page-header flex justify-between gap-3 sm:gap-4",
        inlineActions ? "items-start" : "flex-wrap items-end",
      )}
    >
      <div className="flex min-w-0 max-w-2xl flex-1 items-start gap-3">
        {backHref ? (
          <BackDisc href={backHref} label={backLabel} className="mt-0.5 md:mt-1.5" />
        ) : null}
        <div className="min-w-0 space-y-2">
          {eyebrow ? <p className={eyebrowClass}>{eyebrow}</p> : null}
          <h1 className="text-balance font-serif text-[min(2.25rem,11.5vw)] leading-tight tracking-tight text-paper md:text-[2.75rem]">
            {title}
          </h1>
          {description ? (
            <p className="text-sm leading-relaxed text-fog">
              {description}
            </p>
          ) : null}
        </div>
      </div>
      {actions ? (
        <div
          className={cn(
            "flex items-center gap-2 sm:gap-3",
            inlineActions
              ? "mt-0.5 shrink-0 md:mt-1.5"
              : "w-full flex-wrap sm:w-auto sm:justify-end",
          )}
        >
          {actions}
        </div>
      ) : null}
    </div>
  );
};
