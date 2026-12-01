import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mexicoDay } from "@/lib/pide/hoy";
import { parseWatchIds, platformOpenHref, providerWatchHref } from "@/lib/provider-links";

describe("watch links · the title itself when its id is known", () => {
  it("reads Wikidata rows into ids, dropping anything not shaped like that service's id", () => {
    assert.deepEqual(
      parseWatchIds("MOVIE", [
        { property: "P1874", value: "60022689" },
        { property: "P7595", value: "kdtoNuMVpO3L" },
        { property: "P9586", value: "umc.cmc.3dxg620rtk7ca3ae1j9y24cjb" },
        { property: "P7299", value: "5200" },
        { property: "P7596", value: "series-only" },
      ]),
      { NETFLIX: "60022689", DISNEY: "kdtoNuMVpO3L", APPLE: "umc.cmc.3dxg620rtk7ca3ae1j9y24cjb", MUBI: "5200" },
    );
    assert.deepEqual(parseWatchIds("SERIES", [{ property: "P1874", value: "https://evil" }]), {});
  });

  it("opens the title on Netflix, Disney+, Apple TV and MUBI; the rest keep their search", () => {
    const ids = { NETFLIX: "80231321", DISNEY: "kdtoNuMVpO3L", APPLE: "umc.cmc.1srk2goyh2q2zdxcx605w8vtx", MUBI: "21383" };
    assert.equal(platformOpenHref("NETFLIX", "Sicario", ids, "MOVIE"), "https://www.netflix.com/title/80231321");
    assert.equal(platformOpenHref("DISNEY", "Super Troopers", ids, "MOVIE"), "https://www.disneyplus.com/movies/-/kdtoNuMVpO3L");
    assert.equal(platformOpenHref("DISNEY", "Andor", ids, "SERIES"), "https://www.disneyplus.com/series/-/kdtoNuMVpO3L");
    assert.equal(platformOpenHref("APPLE", "Severance", ids, "SERIES"), "https://tv.apple.com/mx/show/umc.cmc.1srk2goyh2q2zdxcx605w8vtx");
    assert.equal(platformOpenHref("MUBI", "Pineapple Express", ids, "MOVIE"), "https://mubi.com/es/mx/films/21383");
    assert.equal(platformOpenHref("MAX", "Cocaine Bear", ids, "MOVIE"), "https://play.hbomax.com/search?q=Cocaine%20Bear");
    assert.equal(platformOpenHref("NETFLIX", "Sin id", {}, "MOVIE"), "https://www.netflix.com/search?q=Sin%20id");
  });

  it("the ficha chip opens the title for the service itself, never for a channel or a store", () => {
    const deep = { ids: { NETFLIX: "80231321" }, kind: "MOVIE" as const };
    assert.equal(providerWatchHref({ providerId: 8, name: "Netflix" }, "Sicario", null, deep), "https://www.netflix.com/title/80231321");
    assert.match(providerWatchHref({ providerId: 1796, name: "Netflix basic with Ads" }, "Sicario", null, { ids: {}, kind: "MOVIE" }) ?? "", /search/);
    assert.match(providerWatchHref({ providerId: 10, name: "Amazon Video" }, "Sicario", null, deep) ?? "", /primevideo\.com\/search/);
  });
});

describe("para ti hoy · the day", () => {
  it("is Mexico City's date, not UTC's", () => {
    assert.equal(mexicoDay(new Date("2026-12-01T05:30:00Z")), "2026-11-30");
    assert.equal(mexicoDay(new Date("2026-12-01T07:00:00Z")), "2026-12-01");
  });
});
