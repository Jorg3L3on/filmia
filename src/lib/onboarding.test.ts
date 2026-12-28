import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BEDTIME_SLOTS,
  bedtimeCopy,
  hhmmToSlot,
  moonElevation,
  slotToHHMM,
  suggestWeekendFrom,
} from "./onboarding/bedtime";
import { payoffEmptyKind, pickPayoffCard } from "./onboarding/payoff";
import {
  FIRST_STEP,
  MIN_ONBOARDING_TITLES,
  ONBOARDING_STEPS,
  QUICK_PICK_STEP,
  countAccountTitles,
  isOnboardingStepId,
  needsQuickPicks,
  nextStep,
  prevStep,
  quickPickRemaining,
  resolveBienvenidaEntry,
  resolveInitialStep,
  resolveLeave,
  stepIndex,
  stepAnnouncement,
  stepDirection,
} from "./onboarding/steps";
import { pickYearGrid, resolveOnboardingYear, yearGridNeedsFallback } from "./onboarding/year";
import {
  EMPTY_YEAR_SELECTION,
  cycleYearPick,
  selectionFromLibrary,
  yearPickStateOf,
} from "./onboarding/year-grid";
import type { TonightDecks } from "./tonight-store";

describe("bienvenida steps", () => {
  it("walks forward and back through the eight steps", () => {
    assert.equal(ONBOARDING_STEPS.length, 8);
    assert.equal(nextStep("plataformas"), "nunca");
    assert.equal(nextStep("nunca"), "quiero-ver");
    assert.equal(nextStep("intro"), "favorita");
    assert.equal(nextStep("primera-noche"), null);
    assert.equal(prevStep("intro"), null);
    assert.equal(prevStep("anio"), "favorita");
    assert.equal(stepDirection("favorita", "anio"), "forward");
    assert.equal(stepDirection("anio", "favorita"), "back");
    assert.match(stepAnnouncement("favorita"), /Paso 2 de 8/);
  });

  it("resumes a gated account where it left off", () => {
    assert.equal(resolveInitialStep({ onboardingStep: "plataformas" }), "plataformas");
    assert.equal(resolveInitialStep({ onboardingStep: "nope" }), FIRST_STEP);
    assert.equal(resolveInitialStep({ onboardingStep: null }), FIRST_STEP);
  });

  it("never repeats the Bienvenida once it is finished", () => {
    assert.equal(resolveBienvenidaEntry({ onboardedAt: null, cookieOnboarded: false }), "flow");
    assert.equal(resolveBienvenidaEntry({ onboardedAt: null, cookieOnboarded: true }), "flow");
    assert.equal(resolveBienvenidaEntry({ onboardedAt: new Date(), cookieOnboarded: true }), "home");
    assert.equal(resolveBienvenidaEntry({ onboardedAt: new Date(), cookieOnboarded: undefined }), "home");
    // DB says finished, this device's cookie still says no: re-mint it on the way to Hoy.
    assert.equal(resolveBienvenidaEntry({ onboardedAt: new Date(), cookieOnboarded: false }), "resync");
  });
});

describe("tres títulos antes de Hoy (FIL-I11)", () => {
  it("needs three titles to leave for Hoy", () => {
    assert.equal(MIN_ONBOARDING_TITLES, 3);
    assert.equal(needsQuickPicks(0), true);
    assert.equal(needsQuickPicks(2), true);
    assert.equal(needsQuickPicks(3), false);
    assert.equal(resolveLeave(0), QUICK_PICK_STEP);
    assert.equal(resolveLeave(2), QUICK_PICK_STEP);
    assert.equal(resolveLeave(3), "finish");
    assert.equal(resolveLeave(12), "finish");
    assert.equal(quickPickRemaining(0), 3);
    assert.equal(quickPickRemaining(2), 1);
    assert.equal(quickPickRemaining(5), 0);
  });

  it("detours through «Elige 3» after «noche» only when the account is short", () => {
    assert.equal(nextStep("noche", 0), QUICK_PICK_STEP);
    assert.equal(nextStep("noche", 2), QUICK_PICK_STEP);
    assert.equal(nextStep("noche", 3), "primera-noche");
    assert.equal(nextStep("noche"), "primera-noche");
    assert.equal(nextStep(QUICK_PICK_STEP, 3), "primera-noche");
    assert.equal(prevStep(QUICK_PICK_STEP), "noche");
    assert.equal(stepDirection("noche", QUICK_PICK_STEP), "forward");
    assert.equal(stepDirection(QUICK_PICK_STEP, "primera-noche"), "forward");
    assert.equal(stepDirection(QUICK_PICK_STEP, "favorita"), "back");
    // Off the film strip: it lights the last hole and keeps the strip at eight.
    assert.equal(stepIndex(QUICK_PICK_STEP), ONBOARDING_STEPS.length - 1);
    assert.equal(stepAnnouncement(QUICK_PICK_STEP), "Antes de entrar: Elige 3 para empezar");
  });

  it("ends on «Tu primera noche», then Hoy: no ruta step (FIL-I33)", () => {
    assert.equal(nextStep("primera-noche", 3), null);
    assert.equal(ONBOARDING_STEPS.at(-1), "primera-noche");
    assert.equal(isOnboardingStepId("ruta"), false);
    // Someone who stopped on the old «Tu primera ruta» resumes on the payoff, not on «intro».
    assert.equal(resolveInitialStep({ onboardingStep: "ruta" }), "primera-noche");
  });

  it("resumes on «Elige 3»", () => {
    assert.equal(isOnboardingStepId(QUICK_PICK_STEP), true);
    assert.equal(resolveInitialStep({ onboardingStep: QUICK_PICK_STEP }), QUICK_PICK_STEP);
  });

  it("counts each title once, whichever step added it", () => {
    assert.equal(countAccountTitles([]), 0);
    // Library favorite also ticked in the year grid, plus one queued series: two titles.
    assert.equal(countAccountTitles(["MOVIE:1", "MOVIE:1", "SERIES:1"]), 2);
  });
});

describe("lo mejor del año grid", () => {
  it("cycles none → la vi → favorita → none and keeps a single crown", () => {
    let state = EMPTY_YEAR_SELECTION;
    let step = cycleYearPick(state, 1);
    assert.deepEqual(step.changes, [{ tmdbId: 1, to: "seen" }]);
    state = step.selection;
    step = cycleYearPick(state, 1);
    assert.deepEqual(step.changes, [{ tmdbId: 1, to: "favorite" }]);
    state = step.selection;
    assert.equal(yearPickStateOf(state, 1), "favorite");

    // Crown another title: the first one goes back to «la vi».
    state = cycleYearPick(state, 2).selection;
    step = cycleYearPick(state, 2);
    assert.deepEqual(step.changes, [
      { tmdbId: 1, to: "seen" },
      { tmdbId: 2, to: "favorite" },
    ]);
    state = step.selection;
    assert.equal(state.favoriteTmdbId, 2);
    assert.equal(yearPickStateOf(state, 1), "seen");

    step = cycleYearPick(state, 2);
    assert.deepEqual(step.changes, [{ tmdbId: 2, to: "none" }]);
    assert.equal(step.selection.favoriteTmdbId, null);
    assert.equal(yearPickStateOf(step.selection, 2), "none");
    assert.equal(yearPickStateOf(step.selection, 1), "seen");
  });

  it("rebuilds the selection from the library (watched 10 in the grid = crown)", () => {
    const selection = selectionFromLibrary(
      [
        { tmdbId: 5, watched: true, rating: 10 },
        { tmdbId: 6, watched: true, rating: null },
        { tmdbId: 7, watched: false, rating: null },
        { tmdbId: 99, watched: true, rating: 10 },
      ],
      [5, 6, 7],
    );
    assert.deepEqual([...selection.seen].sort(), [5, 6]);
    assert.equal(selection.favoriteTmdbId, 5);
  });

  it("picks the first vote tier with enough titles, else merges by votes", () => {
    const tier = (ids: number[], votes = 1000) => ids.map((tmdbId) => ({ tmdbId, voteCount: votes - tmdbId }));
    assert.equal(pickYearGrid([tier([1, 2, 3, 4, 5, 6, 7, 8, 9]), tier([1, 2])]).length, 9);
    const merged = pickYearGrid([tier([1, 2, 3]), tier([2, 3, 4, 5]), tier([6])]);
    assert.deepEqual(merged.map((item) => item.tmdbId), [1, 2, 3, 4, 5, 6]);
    assert.equal(yearGridNeedsFallback(merged), false);
    assert.equal(yearGridNeedsFallback([1, 2]), true);
    assert.equal(resolveOnboardingYear(new Date("2026-10-06T12:00:00")), 2026);
  });
});

describe("hour drum", () => {
  it("maps slots to HH:MM across midnight and back", () => {
    assert.equal(BEDTIME_SLOTS, 29);
    assert.equal(slotToHHMM(0), "20:00");
    assert.equal(slotToHHMM(14), "23:30");
    assert.equal(slotToHHMM(16), "00:00");
    assert.equal(slotToHHMM(17), "00:15");
    assert.equal(slotToHHMM(28), "03:00");
    assert.equal(slotToHHMM(99), "03:00");
    for (let slot = 0; slot < BEDTIME_SLOTS; slot += 1) {
      assert.equal(hhmmToSlot(slotToHHMM(slot)), slot);
    }
    assert.equal(hhmmToSlot("19:00"), 0);
    assert.equal(hhmmToSlot("05:00"), 28);
    assert.equal(hhmmToSlot("garbage"), 14);
  });

  it("derives copy, moon height and the weekend default", () => {
    assert.equal(bedtimeCopy("23:30"), "Inicio te sugerirá lo que acabe antes de las 23:30.");
    assert.equal(moonElevation(0), 0);
    assert.equal(moonElevation(28), 1);
    assert.equal(suggestWeekendFrom("23:30"), "01:00");
    assert.equal(suggestWeekendFrom("02:30"), "03:00");
  });
});

describe("tu primera noche", () => {
  const card = (id: string, runtimeMinutes: number | null, personal: string | null) => ({
    id,
    name: `Título ${id}`,
    kind: "MOVIE" as const,
    year: 2024,
    rating: null,
    posterPath: null,
    platform: "NETFLIX" as const,
    imdbRating: 7.5,
    runtimeMinutes,
    components: { gusto: 0.5, calidad: 0.5, impulso: 0.2, novedad: 0.1, reposo: 0.5, fatiga: 1 },
    reasons: personal ? [{ kind: "taste_anchor" as const, text: personal, weight: 0.5, personal: true }] : [],
    wildcard: false,
    pinned: false,
    posterAmbient: null,
    queueNote: null,
    overview: null,
    leads: [],
    source: "queue" as const,
    reco: null,
  });
  const decks = (titles: ReturnType<typeof card>[]): TonightDecks => ({
    lenses: titles.length > 0 ? [{ slug: "para-ti", name: "Para ti", kind: "para-ti", titles }] : [],
    nightEnds: { weekday: "23:30", weekend: "01:00" },
    userPlatforms: ["NETFLIX"],
    profileSize: 1,
    computedAt: new Date().toISOString(),
    queueSize: titles.length,
    recosWarming: false,
    tally: { watched: [], notTonight: [] },
  });

  it("returns the top ranked card with its personal reason and the clock fit", () => {
    const now = new Date("2026-10-06T21:00:00"); // Tuesday night, bedtime 23:30
    const result = pickPayoffCard(decks([card("a", 100, "Porque le diste 5★ a Interestelar"), card("b", 300, null)]), now);
    assert.ok(result);
    assert.equal(result.id, "a");
    assert.equal(result.reason, "Porque le diste 5★ a Interestelar");
    assert.equal(result.endsAt, "22:40");
    assert.equal(result.overflowMinutes, 0);
    assert.equal(result.night, true);
    assert.equal(result.platform, "NETFLIX");
  });

  it("past your hour says nothing about how much it runs over (12-14)", () => {
    const late = pickPayoffCard(decks([card("a", 42, null)]), new Date("2026-10-07T00:44:00"));
    assert.equal(late?.pastBedtime, true);
    assert.equal(late?.endsAt, "01:26");
    const early = pickPayoffCard(decks([card("a", 100, null)]), new Date("2026-10-06T21:00:00"));
    assert.equal(early?.pastBedtime, false);
  });

  it("explains an empty deck", () => {
    assert.equal(pickPayoffCard(decks([]), new Date()), null);
    assert.equal(payoffEmptyKind({ userPlatforms: [], queueSize: 0 }), "no-platforms");
    assert.equal(payoffEmptyKind({ userPlatforms: ["MAX"], queueSize: 0 }), "empty-queue");
    assert.equal(payoffEmptyKind({ userPlatforms: ["MAX"], queueSize: 3 }), "nothing-on-platforms");
  });
});
