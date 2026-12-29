import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { backVisitDone, isBackVisit, listenForBack } from "@/lib/back-visit";

describe("back-visit", () => {
  afterEach(backVisitDone);

  it("ya sabe que es un regreso cuando Next, que escucha después, dibuja la página", () => {
    const tab = new EventTarget() as unknown as Window;
    listenForBack(tab);
    const seen: boolean[] = [];
    tab.addEventListener("popstate", () => seen.push(isBackVisit()));
    assert.equal(isBackVisit(), false);
    tab.dispatchEvent(new Event("popstate"));
    assert.deepEqual(seen, [true]);
  });

  it("un regreso vale para una sola visita", () => {
    const tab = new EventTarget() as unknown as Window;
    listenForBack(tab);
    tab.dispatchEvent(new Event("popstate"));
    backVisitDone();
    assert.equal(isBackVisit(), false);
  });
});
