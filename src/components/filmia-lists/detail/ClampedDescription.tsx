"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/**
 * A list's description on the phone: two lines and «más», so the films start higher. On wider
 * screens it is shown whole. «más» only appears when the text really is cut.
 */
export const ClampedDescription = ({ text, className }: { text: string; className?: string }) => {
  const ref = useRef<HTMLParagraphElement | null>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || open) return;
    const measure = () => setCut(node.scrollHeight > node.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [open, text]);

  return (
    <div className={className}>
      <p ref={ref} className={cn("text-[14.5px] leading-[1.45] text-paper/75 sm:text-base sm:leading-relaxed sm:text-paper/70", !open && "line-clamp-2 sm:line-clamp-none")}>
        {text}
      </p>
      {cut && !open ? (
        <button type="button" onClick={() => setOpen(true)} className={cn("mt-0.5 rounded-full text-[14px] font-semibold text-[var(--accent-tint)] sm:hidden", focusRing)}>
          más
        </button>
      ) : null}
    </div>
  );
};
