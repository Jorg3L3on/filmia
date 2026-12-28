import assert from "node:assert/strict";
import { mock, test } from "node:test";
import type { MouseEvent, PointerEvent } from "react";
import { CLICK_WAIT_MS, createSureTap } from "./sure-tap";

const touch = (x = 0, y = 0, extra: object = {}) =>
  ({
    pointerType: "touch",
    isPrimary: true,
    pointerId: 1,
    clientX: x,
    clientY: y,
    currentTarget: { disabled: false },
    ...extra,
  }) as unknown as PointerEvent<HTMLButtonElement>;
const click = (detail = 1) => ({ detail }) as unknown as MouseEvent<HTMLButtonElement>;

const setup = (t: { after: (fn: () => void) => void }) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => mock.timers.reset());
  let runs = 0;
  const on = createSureTap()(() => {
    runs += 1;
  });
  return { on, runs: () => runs };
};

test("un toque con su clic actúa una sola vez", (t) => {
  const { on, runs } = setup(t);
  on.onPointerDown(touch());
  on.onPointerUp(touch());
  on.onClick(click());
  mock.timers.tick(CLICK_WAIT_MS * 10);
  assert.equal(runs(), 1);
});

test("si Safari se queda con el clic, el toque actúa igual", (t) => {
  const { on, runs } = setup(t);
  on.onPointerDown(touch());
  on.onPointerUp(touch());
  assert.equal(runs(), 0);
  mock.timers.tick(CLICK_WAIT_MS);
  assert.equal(runs(), 1);
});

test("un clic que llega tarde no repite la acción, y el toque siguiente sí cuenta", (t) => {
  const { on, runs } = setup(t);
  on.onPointerDown(touch());
  on.onPointerUp(touch());
  mock.timers.tick(CLICK_WAIT_MS);
  on.onClick(click());
  assert.equal(runs(), 1);
  on.onPointerDown(touch());
  on.onPointerUp(touch());
  on.onClick(click());
  assert.equal(runs(), 2);
});

test("deslizar la lista o mover el dedo no agrega nada", (t) => {
  const { on, runs } = setup(t);
  on.onPointerDown(touch());
  on.onPointerCancel();
  on.onPointerDown(touch(0, 0));
  on.onPointerUp(touch(40, 0));
  mock.timers.tick(CLICK_WAIT_MS);
  assert.equal(runs(), 0);
});

test("el ratón y el teclado siguen con su clic; un botón apagado no actúa", (t) => {
  const { on, runs } = setup(t);
  on.onPointerDown(touch(0, 0, { pointerType: "mouse" }));
  on.onPointerUp(touch(0, 0, { pointerType: "mouse" }));
  mock.timers.tick(CLICK_WAIT_MS);
  assert.equal(runs(), 0);
  on.onClick(click());
  on.onClick(click(0));
  assert.equal(runs(), 2);
  on.onPointerDown(touch(0, 0, { currentTarget: { disabled: true } }));
  on.onPointerUp(touch());
  mock.timers.tick(CLICK_WAIT_MS);
  assert.equal(runs(), 2);
});
