"use client";

import { useRouter } from "next/navigation";
import {
  ViewTransition,
  addTransitionType,
  startTransition,
  useEffect,
  useRef,
  useState,
} from "react";
import { finishOnboarding, saveOnboardingStep, type FinishOnboardingResult } from "@/app/actions/onboarding";
import { logoutUser } from "@/app/actions/auth";
import { updateStreamingPlatforms } from "@/app/actions/profile";
import { Button } from "@/components/Button";
import { AmbientBackdrop } from "@/components/onboarding/AmbientBackdrop";
import { BedtimeStep } from "@/components/onboarding/BedtimeStep";
import { FavoriteStep } from "@/components/onboarding/FavoriteStep";
import { FilmStripProgress } from "@/components/onboarding/FilmStripProgress";
import { IntroStep } from "@/components/onboarding/IntroStep";
import { PayoffStep } from "@/components/onboarding/PayoffStep";
import { NeverStep } from "@/components/onboarding/NeverStep";
import { PlatformsStep } from "@/components/onboarding/PlatformsStep";
import { WatchlistStep } from "@/components/onboarding/WatchlistStep";
import { YearStep } from "@/components/onboarding/YearStep";
import { flowTitleKey, type FlowTitle } from "@/components/onboarding/types";
import { useOnboardingPicks } from "@/components/onboarding/useOnboardingPicks";
import type { Platform } from "@/db/enums";
import { answerOr } from "@/lib/action-answer";
import { cn } from "@/lib/cn";
import type { LibraryEntry, SuggestionItem, YearGrid, YearGridItem } from "@/lib/onboarding/load";
import type { PayoffPayload } from "@/lib/onboarding/payoff";
import {
  FIRST_STEP,
  QUICK_PICK_STEP,
  countAccountTitles,
  needsQuickPicks,
  nextStep,
  prevStep,
  quickPickRemaining,
  resolveLeave,
  stepAnnouncement,
  stepDirection,
  type OnboardingStepId,
} from "@/lib/onboarding/steps";
import { dismissToast, getToasts } from "@/lib/toast";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";
import type { NightEnds } from "@/lib/tonight/types";
import { btnLink, glassIconClass } from "@/lib/ui";
import { useKeyboardInset } from "@/lib/use-keyboard-inset";
import { sameIdList, useStickyOptimistic } from "@/lib/use-optimistic-action";

type OnboardingFlowProps = {
  initialStep: OnboardingStepId;
  userName: string | null;
  yearGridPromise: Promise<YearGrid>;
  platforms: Platform[];
  nightEnds: NightEnds;
  library: LibraryEntry[];
  /** What «¿Qué no ves nunca?» already has marked (entry keys). */
  never: string[];
  tmdbConfigured: boolean;
  /** Where finishing lands: Inicio, or the page the person was headed to (FIL-41). Already same-origin. */
  returnTo?: string;
};

const TRANSITION_TYPES = {
  default: "none",
  "bienvenida-forward": "bienvenida-forward",
  "bienvenida-back": "bienvenida-back",
} as const;

const SEARCH_STEPS: OnboardingStepId[] = ["favorita", "anio", "quiero-ver", QUICK_PICK_STEP];

/** The next page did not come: the button works again. */
const ENTER_RELEASE_MS = 10_000;

const favoriteFromLibrary = (library: LibraryEntry[]): { title: FlowTitle; ambient: string | null } | null => {
  const [entry] = library
    .filter((item) => item.inFavoritas && item.watched && item.rating === 10)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!entry) {
    return null;
  }
  return {
    title: {
      tmdbId: entry.tmdbId,
      kind: entry.kind,
      name: entry.name,
      year: entry.year,
      posterPath: entry.posterPath,
      titleId: entry.titleId,
      createdByFlow: false,
    },
    ambient: entry.posterAmbient,
  };
};

const queueFromLibrary = (library: LibraryEntry[]): FlowTitle[] =>
  library
    .filter((item) => item.inWatchlist && !item.watched)
    .map((item) => ({
      tmdbId: item.tmdbId,
      kind: item.kind,
      name: item.name,
      year: item.year,
      posterPath: item.posterPath,
      titleId: item.titleId,
      createdByFlow: false,
    }));

const FINISH_FAILED = "No pudimos abrir Filmia";

export const OnboardingFlow = ({
  initialStep,
  userName,
  yearGridPromise,
  platforms: initialPlatforms,
  nightEnds: initialNightEnds,
  library,
  never: initialNever,
  tmdbConfigured,
  returnTo = "/",
}: OnboardingFlowProps) => {
  const router = useRouter();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState<OnboardingStepId>(initialStep);
  /** The steps this person actually saw, oldest first: «Atrás» walks this, never the strip (UX-02). */
  const [trail, setTrail] = useState<OnboardingStepId[]>([initialStep]);
  const announcement = stepAnnouncement(step);

  const initialFavorite = favoriteFromLibrary(library);
  const [ambient, setAmbient] = useState<string | null>(initialFavorite?.ambient ?? null);
  const [ambientPoster, setAmbientPoster] = useState<string | null>(initialFavorite?.title.posterPath ?? null);

  // What is tapped and what is saved, kept equal however fast the taps are (FIL-144).
  const { picks, favorite, isSavingFavorite, yearSelection, queue, savingQueue } = useOnboardingPicks({
    favorite: initialFavorite?.title ?? null,
    queue: queueFromLibrary(library),
    library,
    onAmbient: (nextAmbient, posterPath) => {
      if (nextAmbient) {
        setAmbient(nextAmbient);
      }
      if (posterPath) {
        setAmbientPoster(posterPath);
      }
    },
  });
  const [extraYearItems, setExtraYearItems] = useState<YearGridItem[]>([]);

  const platformsState = useStickyOptimistic(initialPlatforms, sameIdList);
  // «¿Qué no ves nunca?» (FIL-I64-2): each chip writes at once; this only drives the chips.
  const [never, setNever] = useState<ReadonlySet<string>>(() => new Set(initialNever));
  const libraryTmdbIds = library.map((entry) => entry.tmdbId);
  const [suggestions, setSuggestions] = useState<SuggestionItem[] | null>(null);
  const [nightEnds, setNightEnds] = useState<NightEnds>(initialNightEnds);
  const [payoff, setPayoff] = useState<PayoffPayload | null>(null);
  const [isFinishing, setIsFinishing] = useState(false);
  /** Where «Elige 3» was reached from when the person tried to leave early (skip or finish). */
  const [detourFrom, setDetourFrom] = useState<OnboardingStepId | null>(null);

  // Everything the account holds right now: what it had, plus what the flow added or kept.
  const titleCount = countAccountTitles([
    ...library.map(flowTitleKey),
    ...(favorite ? [flowTitleKey(favorite)] : []),
    ...[...(yearSelection?.seen ?? [])].map((tmdbId) => flowTitleKey({ kind: "MOVIE", tmdbId })),
    ...queue.map(flowTitleKey),
  ]);

  // A platform that was not saved says so where every other step does, even far down the grid.
  const platformsError = platformsState.error;
  useEffect(() => {
    if (platformsError) {
      showActionError({ title: TOAST_COPY.couldNotSave, description: platformsError });
    }
  }, [platformsError]);

  useKeyboardInset(SEARCH_STEPS.includes(step));

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "auto" });
      headingRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [step]);

  const go = (to: OnboardingStepId, options: { back?: boolean } = {}) => {
    if (to !== QUICK_PICK_STEP) {
      setDetourFrom(null);
    }
    setTrail((current) => (options.back ? current.slice(0, -1) : [...current, to]));
    const direction = stepDirection(step, to);
    startTransition(() => {
      addTransitionType(`bienvenida-${direction}`);
      setStep(to);
    });
    void saveOnboardingStep(to).catch(() => null);
  };

  const detour = () => {
    setDetourFrom(step === QUICK_PICK_STEP ? detourFrom : step);
    go(QUICK_PICK_STEP);
  };

  const finish = () => {
    setIsFinishing(true);
    // A new try: the notice of the last one does not follow the person into Inicio.
    for (const item of getToasts()) {
      if (item.title === FINISH_FAILED) {
        dismissToast(item.id);
      }
    }
    void (async () => {
      // The last taps first: once the Bienvenida is closed they can no longer be undone.
      await picks.idle();
      const result = await answerOr<FinishOnboardingResult | { ok: false; reason: "failed"; error: string }>(
        () => finishOnboarding(),
        (error) => ({ ok: false, reason: "failed", error }),
      );
      if (!result.ok) {
        setIsFinishing(false);
        if (result.reason === "failed") {
          showActionError({ title: FINISH_FAILED, description: result.error });
          return;
        }
        // The server counted fewer than three titles: pick them before Inicio.
        detour();
        return;
      }
      router.push(returnTo);
      router.refresh();
      window.setTimeout(() => setIsFinishing(false), ENTER_RELEASE_MS);
    })();
  };

  /** «Saltar a lo mínimo» and «Entrar a Filmia»: Inicio only with three titles in the account. */
  const leave = () => {
    if (resolveLeave(titleCount) === "finish") {
      finish();
      return;
    }
    detour();
  };

  const setPlatforms = (next: Platform[]) => {
    const formData = new FormData();
    next.forEach((platform) => formData.append("platforms", platform));
    platformsState.run(next, () => updateStreamingPlatforms(formData));
    // Suggestions depend on the platform set: refetch on the next visit to that step.
    setSuggestions(null);
  };

  const answered: Record<OnboardingStepId, boolean> = {
    intro: true,
    favorita: favorite != null,
    anio: (yearSelection?.seen.size ?? 0) > 0,
    plataformas: platformsState.value.length > 0,
    nunca: never.size > 0,
    "quiero-ver": queue.length > 0,
    noche: true,
    tres: !needsQuickPicks(titleCount),
    "primera-noche": true,
  };

  const next = nextStep(step, titleCount);
  // The last step shown before this one. A resumed flow has no trail yet: the strip's order is
  // what was shown then, except «Elige 3», whose way in is unknown, so it goes back to the start.
  const previous =
    trail.length > 1 ? (trail[trail.length - 2] ?? null) : step === QUICK_PICK_STEP ? FIRST_STEP : prevStep(step);
  const remaining = quickPickRemaining(titleCount);
  // «¿Qué quieres ver?» asks for the same three titles as the gate, with the same words (UX-06).
  const quickPickBlocked = (step === QUICK_PICK_STEP || step === "quiero-ver") && remaining > 0;

  const primaryLabel =
    step === "intro"
      ? "Empezar"
      : step === QUICK_PICK_STEP
        ? remaining > 0
          ? `Te ${remaining === 1 ? "falta 1" : `faltan ${remaining}`}`
          : detourFrom
            ? "Entrar a Filmia"
            : "Siguiente"
        : step === "quiero-ver" && remaining > 0
          ? `Te ${remaining === 1 ? "falta 1" : `faltan ${remaining}`}`
          : step === "primera-noche"
          ? "Entrar a Filmia"
          : step === "noche"
            ? "Listo"
            : answered[step]
              ? "Siguiente"
              : "Saltar";

  const onPrimary = () => {
    if (quickPickBlocked) {
      return;
    }
    if (step === "primera-noche" || (step === QUICK_PICK_STEP && detourFrom)) {
      leave();
      return;
    }
    if (next) {
      go(next);
    }
  };

  const content = (() => {
    switch (step) {
      case "intro":
        return <IntroStep userName={userName} headingRef={headingRef} />;
      case "favorita":
        return (
          <FavoriteStep
            favorite={favorite}
            tmdbConfigured={tmdbConfigured}
            headingRef={headingRef}
            isSaving={isSavingFavorite}
            onPick={(title) => {
              setAmbientPoster(title.posterPath);
              picks.pickFavorite(title);
            }}
          />
        );
      case "anio":
        return (
          <YearStep
            yearGridPromise={yearGridPromise}
            extraItems={extraYearItems}
            onExtraItem={(item) => setExtraYearItems((current) => (current.some((entry) => entry.tmdbId === item.tmdbId) ? current : [...current, item]))}
            selection={yearSelection}
            onStart={picks.startYear}
            onKnow={picks.knowYear}
            onTap={picks.tapYear}
            tmdbConfigured={tmdbConfigured}
            headingRef={headingRef}
          />
        );
      case "plataformas":
        return (
          <PlatformsStep
            value={platformsState.value}
            onChange={setPlatforms}
            isPending={platformsState.isPending}
            headingRef={headingRef}
          />
        );
      case "nunca":
        return (
          <NeverStep
            value={never}
            onChange={(update) => {
              setNever(update);
              // The suggestions leave out what is marked here: ask for them again.
              setSuggestions(null);
            }}
            headingRef={headingRef}
          />
        );
      case "quiero-ver":
        return (
          <WatchlistStep
            platforms={platformsState.value}
            libraryTmdbIds={libraryTmdbIds}
            queue={queue}
            saving={savingQueue}
            onToggle={picks.toggleQueue}
            suggestions={suggestions}
            onSuggestions={setSuggestions}
            tmdbConfigured={tmdbConfigured}
            headingRef={headingRef}
          />
        );
      case QUICK_PICK_STEP:
        return (
          <WatchlistStep
            variant="tres"
            detoured={detourFrom != null}
            accountTitleCount={titleCount}
            platforms={platformsState.value}
            libraryTmdbIds={libraryTmdbIds}
            queue={queue}
            saving={savingQueue}
            onToggle={picks.toggleQueue}
            suggestions={suggestions}
            onSuggestions={setSuggestions}
            tmdbConfigured={tmdbConfigured}
            headingRef={headingRef}
          />
        );
      case "noche":
        return <BedtimeStep value={nightEnds} onChange={setNightEnds} headingRef={headingRef} />;
      case "primera-noche":
        return (
          <PayoffStep
            payload={payoff}
            onPayload={setPayoff}
            headingRef={headingRef}
            ready={picks.idle}
            onAmbient={(nextAmbient, posterPath) => {
              if (nextAmbient) {
                setAmbient(nextAmbient);
              }
              if (posterPath) {
                setAmbientPoster(posterPath);
              }
            }}
          />
        );
      default:
        return null;
    }
  })();

  return (
    <div className="bienvenida-shell relative isolate flex min-h-[100dvh] flex-col">
      <AmbientBackdrop ambient={ambient} posterPath={ambientPoster} />

      <header className="bienvenida-chrome-top sticky top-0 z-20 px-5 pt-[calc(0.9rem+env(safe-area-inset-top))] pb-3">
        <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-4">
          <FilmStripProgress step={step} />
          {step !== "intro" && step !== "primera-noche" && step !== QUICK_PICK_STEP ? (
            <button type="button" onClick={() => leave()} className={cn(btnLink, "shrink-0")}>
              Saltar a lo mínimo
            </button>
          ) : null}
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pb-8">
        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {announcement}
        </p>
        <ViewTransition key={step} default="none" enter={TRANSITION_TYPES} exit={TRANSITION_TYPES}>
          <div className="bienvenida-step flex flex-1 flex-col">{content}</div>
        </ViewTransition>
      </main>

      <footer
        className="bienvenida-chrome-bottom bienvenida-actions sticky bottom-0 z-20 px-5 pt-3 pb-[calc(max(1rem,env(safe-area-inset-bottom))+var(--keyboard-inset,0px))]"
      >
        <div className="mx-auto flex w-full max-w-xl items-center gap-3">
          {previous && step !== "primera-noche" ? (
            <button
              type="button"
              onClick={() => go(previous, { back: true })}
              aria-label="Paso anterior"
              className={cn(glassIconClass, "size-[50px]")}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m14.5 5.5-6.5 6.5 6.5 6.5" />
              </svg>
            </button>
          ) : null}
          <Button
            size="lg"
            className="press-scale flex-1"
            onClick={onPrimary}
            disabled={quickPickBlocked}
            pending={isFinishing}
            pendingLabel="Abriendo tu sala…"
          >
            {primaryLabel}
          </Button>
        </div>
        {step === "intro" ? (
          <div className="mx-auto mt-1 flex w-full max-w-xl items-center justify-center gap-3">
            <button type="button" onClick={() => leave()} className={cn(btnLink, "px-2")}>
              Saltar a lo mínimo
            </button>
            <button type="button" onClick={() => void answerOr(() => logoutUser(), (error) => showActionError({ title: TOAST_COPY.couldNotLeave, description: error }))} className={cn(btnLink, "px-2")}>
              Salir
            </button>
          </div>
        ) : null}
      </footer>
    </div>
  );
};
