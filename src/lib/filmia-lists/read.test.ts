import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FILMIA_WHERE_NONE_LABEL, filmiaWhere } from "@/lib/filmia-lists/read";

const offer = (providerId: number, name: string) => ({ providerId, name, logoPath: null, logoUrl: null });

describe("filmiaWhere (FIL-I82-2)", () => {
  it("names the streaming service when there is one", () => {
    const where = filmiaWhere({ link: null, flatrate: [offer(8, "Netflix")], rent: [], buy: [] }, []);
    assert.equal(where?.kind, "included");
  });

  it("marks rent and buy", () => {
    assert.equal(filmiaWhere({ link: null, flatrate: [], rent: [offer(2, "Apple TV")], buy: [] }, [])?.label, "Renta en Apple TV");
    assert.equal(filmiaWhere({ link: null, flatrate: [], rent: [], buy: [offer(3, "Google Play Movies")] }, [])?.label, "Compra en Google Play Movies");
  });

  it("says «No disponible en México» when there is no way to see it", () => {
    const where = filmiaWhere({ link: null, flatrate: [], rent: [], buy: [] }, []);
    assert.equal(where?.label, FILMIA_WHERE_NONE_LABEL);
    assert.equal(FILMIA_WHERE_NONE_LABEL, "No disponible en México");
  });

  it("shows nothing when nobody has looked yet", () => {
    assert.equal(filmiaWhere(null, []), null);
  });
});
