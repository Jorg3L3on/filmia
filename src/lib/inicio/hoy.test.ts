import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { avisoOf, boletosOf, puntosDeDiez, remainingFraction, remainingLabel, tandaChip, type EsperaItem } from "./hoy";

const now = new Date("2031-05-10T18:00:00Z");
const hours = (count: number) => new Date(now.getTime() + count * 3_600_000);

const turno = (id: string, extra: Record<string, unknown> = {}) =>
  ({ retoId: id, juego: "gustos", fromName: "Dani", initial: "D", line: "Duelo de gustos · adivinó 7 de 7", fromScore: 7, expiresAt: hours(9), started: false, ...extra }) as never;
const espera = (id: string, extra: Partial<EsperaItem> = {}): EsperaItem => ({
  retoId: id,
  juego: "trivia",
  toName: "Dani",
  initial: "D",
  fromScore: 400,
  expiresAt: hours(31),
  ...extra,
});

describe("remaining time", () => {
  it("says hours when there is an hour or more and minutes below it", () => {
    assert.equal(remainingLabel(hours(9), now), "9 h");
    assert.equal(remainingLabel(new Date(now.getTime() + 47 * 60_000), now), "47 min");
    assert.equal(remainingLabel(now, now), "1 min");
  });

  it("fills the ring by the share of the 48 hours that is left", () => {
    assert.equal(remainingFraction(hours(48), now), 1);
    assert.equal(remainingFraction(hours(24), now), 0.5);
    assert.equal(remainingFraction(hours(-3), now), 0);
    assert.equal(remainingFraction(hours(90), now), 1);
  });
});

describe("score out of ten", () => {
  it("scales every game to ten points", () => {
    assert.equal(puntosDeDiez("gustos", 7), 10);
    assert.equal(puntosDeDiez("gustos", 5), 7);
    assert.equal(puntosDeDiez("trivia", 410), 8);
    assert.equal(puntosDeDiez("trivia", 900), 10);
    assert.equal(puntosDeDiez("mayor", 4), 4);
    assert.equal(puntosDeDiez("mayor", 25), 10);
    assert.equal(puntosDeDiez("mayor", -1), 0);
  });
});

describe("aviso", () => {
  it("is Tu turno with the oldest reto, its rival, game, score and time, and Responder", () => {
    const aviso = avisoOf({ teToca: [turno("r1")], espera: [], tanda: null, now });
    assert.equal(aviso?.kind, "turno");
    if (aviso?.kind !== "turno") return;
    assert.equal(aviso.eyebrow, "Tu turno · 9 h");
    assert.equal(aviso.title, "Dani · Duelo de gustos");
    assert.equal(aviso.puntos, 10);
    assert.equal(aviso.puntosLabel, "10 de 10");
    assert.equal(aviso.boton, "Responder");
    assert.equal(aviso.href, "/extras/retos/r1");
    assert.equal(aviso.initial, "D");
  });

  it("with several retos names the count and the time of the oldest", () => {
    const aviso = avisoOf({ teToca: [turno("r1", { expiresAt: new Date(now.getTime() + 47 * 60_000) }), turno("r2"), turno("r3")], espera: [], tanda: null, now });
    assert.equal(aviso?.eyebrow, "3 retos · 47 min");
    assert.equal(aviso && "href" in aviso ? aviso.href : null, "/extras/retos/r1");
  });

  it("says Seguir when the reto was left half played", () => {
    const aviso = avisoOf({ teToca: [turno("r1", { started: true })], espera: [], tanda: null, now });
    assert.equal(aviso?.kind === "turno" ? aviso.boton : null, "Seguir");
  });

  it("is gray and without a button when the rival is the one who has to play", () => {
    const aviso = avisoOf({ teToca: [], espera: [espera("r9")], tanda: null, now });
    assert.equal(aviso?.kind, "espera");
    if (aviso?.kind !== "espera") return;
    assert.equal(aviso.title, "Le toca a Dani");
    assert.equal(aviso.puntosLabel, "8 de 10");
    assert.equal(aviso.eyebrow, "Esperando · 31 h");
    assert.equal("boton" in aviso, false);
  });

  it("puts the reto waiting for you before the one waiting for the rival", () => {
    assert.equal(avisoOf({ teToca: [turno("r1")], espera: [espera("r9")], tanda: null, now })?.kind, "turno");
  });

  it("offers today's tanda only when no reto is pending and nothing of it is played", () => {
    const tanda = { answered: 0, total: 0, epoch: { from: 1985, to: 1999 } };
    const aviso = avisoOf({ teToca: [], espera: [], tanda, now });
    assert.equal(aviso?.kind, "tanda");
    if (aviso?.kind !== "tanda") return;
    assert.equal(aviso.title, "Cinco cartas nuevas");
    assert.equal(aviso.line, "De 1985 a 1999");
    assert.equal(aviso.boton, "Jugar");
    assert.equal(avisoOf({ teToca: [], espera: [espera("r9")], tanda, now })?.kind, "espera");
    assert.equal(avisoOf({ teToca: [], espera: [], tanda: { ...tanda, answered: 2, total: 5 }, now }), null);
  });

  it("is nothing when nothing is pending", () => {
    assert.equal(avisoOf({ teToca: [], espera: [], tanda: null, now }), null);
  });
});

describe("boletos", () => {
  it("names the tanda's real state", () => {
    assert.equal(tandaChip(0, 0), "Nueva");
    assert.equal(tandaChip(3, 5), "3 de 5");
    assert.equal(tandaChip(5, 5), "Hecha");
  });

  it("lists the tanda, the pending daily and today's premiere, each with its state and door", () => {
    const boletos = boletosOf({
      tanda: { answered: 3, total: 5, posters: ["/a.jpg", "/b.jpg"] },
      diaria: { id: "linea", name: "La línea", href: "/extras/linea", state: "half", posters: ["/c.jpg"] },
      estreno: { tmdbId: 7, name: "Dune", posterPath: "/d.jpg" },
    });
    assert.deepEqual(
      boletos.map((boleto) => [boleto.id, boleto.name, boleto.estado, boleto.href, boleto.activo]),
      [
        ["tanda", "La tanda", "3 de 5", "/extras/tanda", true],
        ["diaria", "La línea", "A medias", "/extras/linea", true],
        ["estreno", "Dune", "Estreno hoy", "/titulos/tmdb/pelicula/7", false],
      ],
    );
  });

  it("lights no arrow on a finished tanda and skips a closed daily or a day without premiere", () => {
    const boletos = boletosOf({ tanda: { answered: 5, total: 5, posters: [] }, diaria: null, estreno: null });
    assert.equal(boletos.length, 1);
    assert.equal(boletos[0]!.activo, false);
    assert.equal(boletos[0]!.estado, "Hecha");
  });

  it("calls a daily not started yet «Nueva»", () => {
    const [, diaria] = boletosOf({
      tanda: { answered: 0, total: 0, posters: [] },
      diaria: { id: "mayor", name: "Mayor o menor", href: "/extras/mayor", state: "new", posters: [] },
      estreno: null,
    });
    assert.equal(diaria!.estado, "Nueva");
    assert.equal(diaria!.activo, true);
  });
});
