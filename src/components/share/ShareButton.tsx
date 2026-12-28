"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { readBrowserConnection, scheduleIdleWork } from "@/lib/nav-prefetch";
import { shareImageRequest } from "@/lib/share-card";
import { showToast } from "@/lib/toast";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";

type ShareButtonProps = {
  /** `/compartir/…` path of the public page (signed on the server). */
  path: string;
  title: string;
  text: string;
  /** Name of the shared card image, e.g. «athena.jpg»; its extension is the image's type. */
  fileName: string;
  /** The image to attach; the page's OG card by default (a 9:16 story for compat). Null: the link alone. */
  imagePath?: string | null;
  /** Hash of what the review or title card draws: another version is another image. */
  cardVersion?: string;
  className?: string;
  ariaLabel?: string;
  children: ReactNode;
};

/** A page still loading after this (a slow TMDB block) no longer holds the image back. */
const MAX_WAIT_MS = 4000;

export const isAbort = (error: unknown) => error instanceof DOMException && error.name === "AbortError";

export const copyLink = async (url: string) => {
  try {
    await navigator.clipboard.writeText(url);
    showToast({ title: TOAST_COPY.linkCopied, description: "Pégalo donde quieras compartirlo." });
  } catch {
    showActionError({ title: TOAST_COPY.couldNotCopyLink, description: url });
  }
};

/**
 * Compartir (FIL-I15-5): the system share sheet with the card image and
 * the public link; without `navigator.share` it copies the link. The image is
 * fetched once the button is on screen and the page is idle, because iOS only
 * opens the sheet inside the tap's user activation, so the click itself never
 * waits. With Save-Data it is only fetched when the button is pressed.
 */
export const ShareButton = ({
  path,
  title,
  text,
  fileName,
  imagePath,
  cardVersion,
  className,
  ariaLabel,
  children,
}: ShareButtonProps) => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<File | null>(null);

  useEffect(() => {
    const button = buttonRef.current;
    if (imagePath === null || !button || typeof navigator.share !== "function" || typeof IntersectionObserver === "undefined") {
      return;
    }
    const request = shareImageRequest(path, { imagePath, cardVersion });
    let cancelled = false;
    let started = false;
    let cancelIdle = () => {};
    let maxWait: number | undefined;
    const load = () => {
      if (started) {
        return;
      }
      started = true;
      fetch(request.url, { cache: request.cache, priority: "low" })
        .then((response) => (response.ok ? response.blob() : null))
        .then((blob) => {
          if (!cancelled && blob) {
            fileRef.current = new File([blob], fileName, { type: blob.type || "image/png" });
          }
        })
        .catch(() => {
          // The link alone is still worth sharing.
        });
    };
    const whenIdle = () => {
      cancelIdle = scheduleIdleWork(load);
    };
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) {
        return;
      }
      observer.disconnect();
      if (document.readyState === "complete") {
        whenIdle();
        return;
      }
      window.addEventListener("load", whenIdle, { once: true });
      maxWait = window.setTimeout(load, MAX_WAIT_MS);
    });
    if (!readBrowserConnection()?.saveData) {
      observer.observe(button);
    }
    button.addEventListener("pointerdown", load);
    return () => {
      cancelled = true;
      // An edited card is another image: the old one is never sent.
      fileRef.current = null;
      observer.disconnect();
      window.removeEventListener("load", whenIdle);
      window.clearTimeout(maxWait);
      cancelIdle();
      button.removeEventListener("pointerdown", load);
    };
  }, [path, fileName, imagePath, cardVersion]);

  const share = () => {
    const url = new URL(path, window.location.origin).href;
    if (typeof navigator.share !== "function") {
      void copyLink(url);
      return;
    }
    const file = fileRef.current;
    const withFile = file && navigator.canShare?.({ files: [file] });
    navigator
      .share(withFile ? { title, text, url, files: [file] } : { title, text, url })
      .catch((error: unknown) => {
        if (!isAbort(error)) {
          void copyLink(url);
        }
      });
  };

  return (
    <button ref={buttonRef} type="button" onClick={share} className={className} aria-label={ariaLabel}>
      {children}
    </button>
  );
};

export const ShareIcon = ({ className }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12" />
  </svg>
);
