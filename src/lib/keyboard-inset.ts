/**
 * How much of the screen the phone's keyboard takes. Two numbers, because Safari also slides the
 * page up to show the field:
 * - `--keyboard-height`: the keyboard. What is left for a sheet.
 * - `--keyboard-inset`: the part that still covers the bottom of the page after that slide.
 */
type Measured = {
  innerHeight: number;
  visualViewport?: { height: number; offsetTop: number; scale?: number } | null;
};

export const measureKeyboard = (win: Measured) => {
  const viewport = win.visualViewport;
  if (!viewport) {
    return { height: 0, inset: 0 };
  }
  // A pinch zoom also shrinks the visible part: that is not a keyboard.
  const height = Math.max(0, Math.round(win.innerHeight - viewport.height * (viewport.scale ?? 1)));
  return { height, inset: height === 0 ? 0 : Math.max(0, Math.round(height - viewport.offsetTop)) };
};

type Root = { style: { setProperty: (name: string, value: string) => void; removeProperty: (name: string) => string } };

export const writeKeyboard = (root: Root, win: Measured) => {
  const { height, inset } = measureKeyboard(win);
  root.style.setProperty("--keyboard-height", `${height}px`);
  root.style.setProperty("--keyboard-inset", `${inset}px`);
};

export const clearKeyboard = (root: Root) => {
  root.style.removeProperty("--keyboard-height");
  root.style.removeProperty("--keyboard-inset");
};
