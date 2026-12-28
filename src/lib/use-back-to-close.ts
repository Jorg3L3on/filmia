"use client";

import { useEffect, useRef } from "react";
import { overlayHistory } from "@/lib/overlay-history";

/** For dialogs that do not use `Sheet`: Back closes them and the page under them stays. */
export const useBackToClose = (open: boolean, onClose: () => void) => {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => (open ? overlayHistory().open(() => close.current()) : undefined), [open]);
};
