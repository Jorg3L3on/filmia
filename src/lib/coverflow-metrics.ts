export const COVERFLOW_CARD_WIDTH = 340;
export const COVERFLOW_CARD_WIDTH_SHEET = 156;
export const COVERFLOW_CARD_WIDTH_MIN = 148;
export const COVERFLOW_CARD_WIDTH_SHEET_MIN = 112;
export const COVERFLOW_CARD_WIDTH_MAX_WIDE = 400;
export const COVERFLOW_CARD_WIDTH_CINEMATIC_MIN = 200;
export const COVERFLOW_CARD_WIDTH_CINEMATIC_MAX = 440;
export const COVERFLOW_DRAG_THRESHOLD = 6;
export const COVERFLOW_WHEEL_SENSITIVITY = 0.0044;
/**
 * Critically damped settle (rad/s): eases in instead of jolting and rests in ~0.43 s
 * (26 frames at 60 Hz), no more frames than the old 0.24-per-frame lerp.
 */
export const COVERFLOW_SPRING_OMEGA = 20;
/** At rest below half a pixel of travel (~215 px per card at the hero). */
export const COVERFLOW_SPRING_REST_OFFSET = 0.002;
export const COVERFLOW_SPRING_REST_VELOCITY = 0.05;
/** Per 60 Hz frame; scaled by real frame time so 120 Hz coasts the same. */
export const COVERFLOW_COAST_FRICTION = 0.9;
export const COVERFLOW_COAST_MIN_VELOCITY = 0.003;
export const COVERFLOW_WHEEL_SNAP_MS = 70;
export const COVERFLOW_VISIBLE_SPAN = 5;
/** Asomo (FIL-I21-4): the phone's L+R fan spread, tunable ±10 % on the device. */
export const COVERFLOW_ASOMO_SPREAD = 1.72;
/** Side room below this is a phone-sized stage: the Asomo numbers apply. */
export const COVERFLOW_ASOMO_ROOM_MAX = 120;
export const COVERFLOW_PAGE_POSTER_SIZES =
  "(max-width: 640px) 68vw, (max-width: 1024px) 42vw, 400px";
/** Cards four or more places away on a phone: culled for at least one more crossing, so a thumbnail-sized file will do (at three the big file must already be loading). */
export const COVERFLOW_FAR_POSTER_SIZES = "(max-width: 640px) 24vw, 160px";
export const COVERFLOW_SHEET_POSTER_SIZES = "(max-width: 640px) 36vw, 156px";

/** Phone stages never show cards past this many places from the hero (FIL-I58-2). */
export const COVERFLOW_PHONE_CULL_DISTANCE = 2.5;

/**
 * Cinematic cards on a phone-sized stage farther than 2.5 places from the hero sit behind the
 * ±1 and ±2 cards and off the edge: not drawn at all, so the GPU never composites them.
 */
export const isCoverflowCardCulled = (offset: number, sideRoom: number, cinematic: boolean) =>
  cinematic &&
  Math.max(10, sideRoom) < COVERFLOW_ASOMO_ROOM_MAX &&
  Math.abs(offset) > COVERFLOW_PHONE_CULL_DISTANCE;

export type CoverflowCardMetrics = {
  rotateY: number;
  translateX: number;
  translateZ: number;
  translateY: number;
  scale: number;
  brightness: number;
  opacity: number;
  blur: number;
  zIndex: number;
  isActive: boolean;
};

export type CoverflowPaintedCard = {
  root: HTMLElement;
  /** The thin box that moves (transform, opacity, z-index, visibility); falls back to `root`. */
  mover?: HTMLElement | null;
  face: HTMLElement | null;
  dim: HTMLElement | null;
  caption: HTMLElement | null;
  link: HTMLElement | null;
  /** Last values written, so a frame only touches what changed (no same-value writes). */
  painted?: Record<string, string | number | boolean>;
};

let reducedMotionQuery: MediaQueryList | null = null;

/** Read every painted frame: one cached MediaQueryList, not a new one per card per frame. */
export const prefersCoverflowReducedMotion = () => {
  if (typeof window === "undefined") {
    return false;
  }
  reducedMotionQuery ??= window.matchMedia("(prefers-reduced-motion: reduce)");
  return reducedMotionQuery.matches;
};

export const clampCoverflowIndex = (value: number, max: number) =>
  Math.min(Math.max(value, 0), Math.max(max, 0));

/**
 * One step of a critically damped spring toward 0, in closed form: the same
 * elapsed time lands in the same place whatever the frame rate.
 * `offset` is position − target (cards); `velocity` is cards per second.
 */
export const stepCoverflowSpring = (
  offset: number,
  velocity: number,
  dtSeconds: number,
  omega = COVERFLOW_SPRING_OMEGA,
) => {
  const decay = Math.exp(-omega * dtSeconds);
  const c = velocity + omega * offset;
  return {
    offset: (offset + c * dtSeconds) * decay,
    velocity: (velocity - omega * c * dtSeconds) * decay,
  };
};

/** How close to the centre a card must sit to be the focused one (its ficha opens on a tap). */
export const COVERFLOW_FOCUS_DISTANCE = 0.45;

/**
 * Whether card `index` is the focused one with the deck at `display`. The engine paints the
 * `is-focused` class from this, and a tap asks it too: React re-renders (the press state)
 * rewrite the class, so the DOM is not a reliable source at click time (FIL-62).
 */
export const isCoverflowFocused = (index: number, display: number) =>
  Math.abs(index - display) < COVERFLOW_FOCUS_DISTANCE;

export const getCoverflowCardMetrics = (
  offset: number,
  sideRoom: number,
  compact = false,
  cinematic = false,
): CoverflowCardMetrics => {
  const distance = Math.abs(offset);
  const side = Math.sign(offset) || 0;
  const isActive = distance < COVERFLOW_FOCUS_DISTANCE;
  const fittedRoom = Math.max(10, sideRoom);

  if (cinematic) {
    // Soft floating L+R fan: neighbors on both sides rotateY toward center, scale down,
    // translateZ back and dim (JOR-221 soft-coverflow). «Asomo» (FIL-I21-4): on the phone
    // the ±1 cards spread ×1.72, scale 0.86, turn 32° and keep 70 % brightness with no blur,
    // so each neighbour peeks ~44 px past the hero at 390 wide instead of 14 px dimmed and
    // blurred. The hero itself does not change; wider stages keep their ×1.28 fan.
    const spread =
      fittedRoom *
      (1 - Math.exp(-distance * 1.12)) *
      (fittedRoom < COVERFLOW_ASOMO_ROOM_MAX ? COVERFLOW_ASOMO_SPREAD : 1.28);
    const rotateCap = fittedRoom < 80 ? 40 : 56;

    return {
      rotateY: -side * Math.min(distance * 32, rotateCap),
      translateX: side * spread,
      translateZ: -Math.min(distance * 96, 260),
      translateY: isActive ? -2 : Math.min(distance * 2.4, 9),
      scale: 1 - Math.min(distance * 0.14, 0.34),
      brightness: Math.max(0.38, 1 - distance * 0.3),
      opacity: distance > 5.2 ? Math.max(0, 1 - (distance - 5.2) * 1.4) : 1,
      // No blur on the neighbours that peek (±1); ±2 and beyond keep a modest blur
      // (they sit behind the ±1 cards on the phone anyway).
      blur: isActive || distance < 1.5 ? 0 : Math.min(distance * 2.1, 5.2),
      zIndex: Math.round(900 - distance * 80),
      isActive,
    };
  }

  const spread = fittedRoom * (1 - Math.exp(-distance * (compact ? 0.86 : 0.78)));
  const rotateCap = compact ? 22 : fittedRoom < 90 ? 18 : 32;

  return {
    rotateY: -side * Math.min(distance * (compact ? 11 : 9.5), rotateCap),
    translateX: side * spread,
    translateZ: -Math.min(distance * (compact ? 22 : 22), compact ? 64 : 72),
    translateY: isActive ? -8 : Math.min(distance * (compact ? 6 : 4), compact ? 16 : 14),
    scale: 1 - Math.min(distance * (compact ? 0.12 : 0.055), compact ? 0.28 : 0.14),
    brightness: Math.max(compact ? 0.62 : 0.55, 1 - distance * (compact ? 0.14 : 0.16)),
    opacity: distance > 5.2 ? Math.max(0, 1 - (distance - 5.2) * 1.4) : 1,
    blur: 0,
    zIndex: Math.round(900 - distance * 80),
    isActive,
  };
};

const setAttributeIfChanged = (node: HTMLElement, name: string, value: string) => {
  if (node.getAttribute(name) !== value) {
    node.setAttribute(name, value);
  }
};

/** Side-card blur moves in half-pixel steps: a few re-filters per card per move, not one a frame. */
export const quantizeCoverflowBlur = (blurPx: number) => Math.round(blurPx * 2) / 2;

/** The card's transform: lite neighbours do not turn. */
export const coverflowTransform = (metrics: CoverflowCardMetrics, flat: boolean) => {
  const rotate = flat ? 0 : metrics.rotateY;
  return `translate3d(${metrics.translateX.toFixed(1)}px, ${metrics.translateY.toFixed(1)}px, ${metrics.translateZ.toFixed(1)}px) rotateY(${rotate.toFixed(2)}deg) scale(${metrics.scale.toFixed(4)})`;
};

export const paintCoverflowCard = (
  node: CoverflowPaintedCard,
  offset: number,
  sideRoom: number,
  compact: boolean,
  // Kept for callers: `will-change` is now set once in CSS (FIL-I58-3), not toggled per move.
  _moving: boolean,
  cinematic = false,
  lite = false,
  /** A release is playing these four on the compositor: write only the discrete state (FIL-I58-5). */
  animated = false,
) => {
  const metrics = getCoverflowCardMetrics(offset, sideRoom, compact, cinematic);
  const { root, face, dim, caption, link } = node;
  const mover = node.mover ?? root;
  // Stepped by whole places (FIL-I58-3): z-index changes only when two cards swap order, not
  // every frame; the 3D depth already sorts the cards between those steps.
  const zIndex = metrics.isActive ? 920 : 900 - Math.round(Math.abs(offset)) * 80;
  const hidden = metrics.opacity < 0.08;
  const culled = isCoverflowCardCulled(offset, sideRoom, cinematic);
  const painted = (node.painted ??= {});
  const write = (key: string, value: string | number | boolean, apply: () => void) => {
    if (painted[key] !== value) {
      painted[key] = value;
      apply();
    }
  };

  // Lite sala (FIL-I21-4): the neighbours keep their spread and scale but do not turn, so a
  // weak phone composites flat layers (translate + scale) instead of 3D-rotated ones.
  const transform = coverflowTransform(metrics, lite && cinematic);
  const opacity = String(metrics.opacity);
  if (!animated) {
    write("transform", transform, () => (mover.style.transform = transform));
    write("opacity", opacity, () => (mover.style.opacity = opacity));
  }
  write("zIndex", zIndex, () => (mover.style.zIndex = String(zIndex)));
  write("culled", culled, () => (mover.style.visibility = culled ? "hidden" : ""));
  write("pointerEvents", hidden, () => (mover.style.pointerEvents = hidden ? "none" : "auto"));
  // React also renders the class, aria-selected and the link's tabIndex (and may reset
  // them on a re-render): compare with the DOM itself, not the cache.
  if (root.classList.contains("is-focused") !== metrics.isActive) {
    root.classList.toggle("is-focused", metrics.isActive);
  }
  setAttributeIfChanged(root, "aria-selected", metrics.isActive ? "true" : "false");
  setAttributeIfChanged(root, "aria-hidden", hidden ? "true" : "false");
  const tabIndex = metrics.isActive ? 0 : -1;
  if (link && link.tabIndex !== tabIndex) {
    link.tabIndex = tabIndex;
  }

  if (face && !animated) {
    // Blur on the face (not the transformed root) so preserve-3d stays intact.
    // Focused hero stays unblurred (overflow clips sides). Lite: no blur at all.
    const rawBlur = metrics.isActive || lite ? 0 : metrics.blur;
    const blurPx = quantizeCoverflowBlur(
      prefersCoverflowReducedMotion() ? Math.min(rawBlur, 2.5) * 0.45 : rawBlur,
    );
    const filter = blurPx > 0 ? `blur(${blurPx}px)` : "none";
    write("filter", filter, () => (face.style.filter = filter));
  }

  if (dim && !animated) {
    const dimOpacity = (1 - metrics.brightness).toFixed(2);
    write("dim", dimOpacity, () => (dim.style.opacity = dimOpacity));
  }

  if (caption && !animated) {
    const captionOpacity = !compact && Math.abs(offset) < 3.2 ? "1" : "0";
    write("caption", captionOpacity, () => (caption.style.opacity = captionOpacity));
  }
};

export const measureCoverflowCardWidth = (
  stageWidth: number,
  compact: boolean,
  stageHeight = 0,
  cinematic = false,
) => {
  if (compact) {
    return Math.round(
      Math.min(
        COVERFLOW_CARD_WIDTH_SHEET,
        Math.max(COVERFLOW_CARD_WIDTH_SHEET_MIN, stageWidth * 0.36),
      ),
    );
  }

  const maxWidth = cinematic
    ? stageWidth >= 900
      ? COVERFLOW_CARD_WIDTH_CINEMATIC_MAX
      : 360
    : stageWidth >= 900
      ? COVERFLOW_CARD_WIDTH_MAX_WIDE
      : COVERFLOW_CARD_WIDTH;
  // Esta noche: dominant hero (phone ~62% of the stage). Historial keeps prior fill.
  const widthRatio = cinematic
    ? stageWidth >= 700
      ? 0.38
      : 0.62
    : stageWidth >= 700
      ? 0.4
      : 0.5;
  const widthBased = stageWidth * widthRatio;
  const heightBased =
    stageHeight > 0 ? stageHeight / 1.52 : Number.POSITIVE_INFINITY;
  const minWidth = cinematic
    ? Math.min(COVERFLOW_CARD_WIDTH_CINEMATIC_MIN, heightBased)
    : COVERFLOW_CARD_WIDTH_MIN;

  return Math.round(
    Math.min(maxWidth, Math.max(minWidth, Math.min(widthBased, heightBased))),
  );
};
