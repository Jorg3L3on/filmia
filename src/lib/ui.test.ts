import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  btnDanger,
  btnGhost,
  btnPrimary,
  btnSecondary,
  btnSuccess,
  buttonClass,
  fieldClass,
  safeAreaInsetBottomClass,
  safeAreaInsetTopClass,
  safeAreaInsetXPadClass,
  safeAreaMainPadClass,
  safeAreaStickyUnderHeaderClass,
  safeAreaTabBarPadClass,
  safeAreaToastBottomClass,
  sheetLayerClass,
  sheetOverlayClass,
  sheetPanelClass,
  toastLayerClass,
} from "./ui";

describe("buttonClass", () => {
  it("exposes primary, secondary, ghost, danger, and success variants", () => {
    // One glass for the app (FIL-140): no orange in any button.
    assert.match(btnPrimary, /vidrio vidrio-fuerte/);
    assert.match(btnSecondary, /vidrio/);
    assert.doesNotMatch(btnSecondary, /vidrio-fuerte/);
    for (const button of [btnPrimary, btnSecondary, btnGhost, btnSuccess]) assert.doesNotMatch(button, /(bg|border|text)-accent/);
    assert.match(btnGhost, /text-paper/);
    assert.doesNotMatch(btnGhost, /vidrio/);
    assert.match(btnDanger, /vidrio-peligro/);
  });

  it("uses 36/44/50 pills, and the small one still gives the finger 44 px", () => {
    const sm = buttonClass({ size: "sm" });
    const md = buttonClass({ size: "md" });
    const lg = buttonClass({ size: "lg" });
    assert.match(sm, /vidrio-toque h-9/);
    assert.match(md, /h-11/);
    assert.match(lg, /h-\[50px\]/);
    assert.match(md, /rounded-full/);
  });

  it("marks pending", () => {
    const pending = buttonClass({ pending: true, size: "lg" });
    assert.match(pending, /cursor-wait/);
  });
});

describe("sheet tokens", () => {
  it("uses floating glass surface, 50% scrim, layers above the tab bar, radius, and safe-area", () => {
    const panel = sheetPanelClass();
    assert.match(panel, /glass-panel glass-sheet/);
    assert.match(panel, /rounded-sheet/);
    assert.match(panel, /mx-1\.5 mb-1\.5/);
    assert.match(panel, /safe-area-inset-bottom/);
    assert.match(panel, /sheet-rise/);
    assert.match(sheetOverlayClass, /bg-black\/50/);
    assert.equal(sheetLayerClass.preview, "z-sheet-preview");
    assert.equal(sheetLayerClass.default, "z-sheet");
    assert.equal(sheetLayerClass.top, "z-sheet-top");
    assert.equal(toastLayerClass, "z-toast");
  });
});

describe("safe-area tokens (JOR-220)", () => {
  it("exposes top/bottom insets for chrome, tabs, main, toast, sticky", () => {
    assert.match(safeAreaInsetTopClass, /safe-area-inset-top/);
    assert.match(safeAreaInsetBottomClass, /safe-area-inset-bottom/);
    assert.match(safeAreaTabBarPadClass, /safe-area-inset-bottom/);
    assert.match(safeAreaMainPadClass, /safe-area-inset-bottom/);
    assert.match(safeAreaToastBottomClass, /safe-area-inset-bottom/);
    assert.match(safeAreaToastBottomClass, /4rem\+0\.75rem\+max\(env\(safe-area-inset-bottom\),0\.75rem\)/);
    assert.match(safeAreaToastBottomClass, /sm:bottom-8/);
    assert.match(safeAreaStickyUnderHeaderClass, /safe-area-inset-top/);
  });
});

describe("iPhone pass tokens (JOR-218)", () => {
  it("sticky bars: at the notch on phones (no SiteHeader, FIL-I44-5), under the h-14 header from sm", () => {
    assert.match(safeAreaStickyUnderHeaderClass, /^top-0 /);
    assert.match(safeAreaStickyUnderHeaderClass, /sm:top-\[calc\(3\.5rem\+env\(safe-area-inset-top\)\)\]/);
  });

  it("exports landscape X insets and sheet max-height uses dvh", () => {
    assert.match(safeAreaInsetXPadClass, /safe-area-inset-left/);
    assert.match(safeAreaInsetXPadClass, /safe-area-inset-right/);
    const panel = sheetPanelClass();
    assert.match(panel, /92dvh/);
    assert.match(panel, /100dvh/);
    assert.match(panel, /safe-area-inset-top/);
  });

  it("fieldClass uses text-base on mobile to avoid iOS input zoom", () => {
    assert.match(fieldClass, /text-base/);
  });
});
