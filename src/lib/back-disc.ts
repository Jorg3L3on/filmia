import { navOrigin, pageKeyOf, type NavEntry } from "@/lib/nav-origin";

/**
 * The back disc of a sub-page names one place («Volver a Cine»). When that place is the page the
 * user came from, going back in the browser's history returns to the exact spot; a new link would
 * open it at the top. Otherwise (direct link, or coming from somewhere else) it is a plain link.
 */
export const discGoesBack = ({
  stack,
  current,
  href,
  historyLength,
}: {
  stack: readonly NavEntry[];
  current: string;
  href: string;
  historyLength: number;
}) => {
  const top = stack.at(-1);
  const origin = navOrigin(stack);
  return (
    historyLength > 1 &&
    top != null &&
    origin != null &&
    pageKeyOf(top.href) === pageKeyOf(current) &&
    pageKeyOf(origin.href) === pageKeyOf(href)
  );
};
