import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { avisoOf, boletosOf, diariasOf, empezarOf, empezarPide, puntosDeDiez, remainingFraction, remainingLabel, sinRepetir, tandaChip, type EsperaItem } from "./hoy";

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
    assert.equal(remainingLabel(hours(26_632), now), "48 h");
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
    assert.equal(aviso.title, "Dani · Gustos");
    assert.equal(aviso.label, "Dani te retó a Duelo de gustos. Hizo 10 de 10. Tu turno · 9 h. Responder");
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

  it("is gray, without a button and opens your reto when the rival is the one who has to play", () => {
    const aviso = avisoOf({ teToca: [], espera: [espera("r9")], tanda: null, now });
    assert.equal(aviso?.kind, "espera");
    if (aviso?.kind !== "espera") return;
    assert.equal(aviso.eyebrow, "Le toca a Dani");
    assert.equal(aviso.title, "Tu reto · Trivia");
    assert.equal(aviso.puntosLabel, "8 de 10 · 31 h");
    assert.equal(aviso.href, "/extras/retos/r9");
    assert.equal(avisoOf({ teToca: [], espera: [espera("r9"), espera("r8")], tanda: null, now })?.eyebrow, "Esperando 2 retos");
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
    assert.deepEqual(aviso.posters, []);
    const dealt = avisoOf({ teToca: [], espera: [], tanda: { ...tanda, total: 5, posters: ["/a.jpg", "/b.jpg", "/c.jpg", "/d.jpg"] }, now });
    assert.deepEqual(dealt?.kind === "tanda" ? dealt.posters : null, ["/a.jpg", "/b.jpg", "/c.jpg"]);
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
      boletos.map((boleto) => [boleto.id, boleto.categoria, boleto.name, boleto.linea, boleto.estado, boleto.tono, boleto.href, boleto.activo]),
      [
        ["tanda", "Diaria", "La tanda", "Te faltan 2", "3 de 5", "fresh", "/extras/tanda", true],
        ["diaria", "Diaria", "La línea", "Sigue donde ibas", "A medias", "fresh", "/extras/linea", true],
        ["estreno", "En cines", "Dune", "Se estrena hoy", "Hoy", "quiet", "/titulos/tmdb/pelicula/7", false],
      ],
    );
  });

  it("lights no arrow on a finished tanda and skips a missing daily or a day without premiere", () => {
    const boletos = boletosOf({ tanda: { answered: 5, total: 5, posters: [] }, diaria: null, estreno: null });
    assert.equal(boletos.length, 1);
    assert.equal(boletos[0]!.activo, false);
    assert.equal(boletos[0]!.estado, "Hecha");
    assert.equal(boletos[0]!.tono, "ok");
  });

  it("keeps a played daily as «Hecha», in green and with no lit arrow", () => {
    const [, diaria] = boletosOf({
      tanda: { answered: 5, total: 5, posters: [] },
      diaria: { id: "detalle", name: "Detalle", href: "/extras/detalle", state: "played", posters: ["/a.jpg"] },
      estreno: null,
    });
    assert.deepEqual([diaria!.estado, diaria!.tono, diaria!.activo, diaria!.accion], ["Hecha", "ok", false, "Ver resultado"]);
  });

  it("says the tanda's years while it is new and what is left once started", () => {
    const tanda = { total: 5, posters: [], epoch: { from: 1985, to: 1999 } };
    assert.equal(boletosOf({ tanda: { ...tanda, answered: 0 }, diaria: null, estreno: null })[0]!.linea, "De 1985 a 1999");
    assert.equal(boletosOf({ tanda: { ...tanda, answered: 4 }, diaria: null, estreno: null })[0]!.linea, "Te falta 1");
  });

  it("calls a daily not started yet «Nueva»", () => {
    const [, diaria] = boletosOf({
      tanda: { answered: 0, total: 0, posters: [] },
      diaria: { id: "mayor", name: "Mayor o menor", href: "/extras/mayor", state: "new", posters: [] },
      estreno: null,
    });
    assert.equal(diaria!.estado, "Nueva");
    assert.equal(diaria!.linea, "Tu racha de hoy");
    assert.equal(diaria!.activo, true);
  });
});

describe("las diarias de hoy (FIL-I85-6)", () => {
  const diaria = (id: string, state: "new" | "half" | "played", resultado?: string) => ({ id, name: id, href: `/extras/${id}`, state, resultado });

  it("is nothing when no daily is launched", () => {
    assert.equal(diariasOf([], "9 h 12 min"), null);
  });

  it("puts the half-played one first, then the new ones, then what is done, each with its real state", () => {
    const diarias = diariasOf([diaria("mayor", "played"), diaria("detalle", "new"), diaria("linea", "half"), diaria("reparto", "played", "4 de 6")], "9 h 12 min");
    assert.deepEqual(diarias?.fichas.map((ficha) => [ficha.id, ficha.tono, ficha.estado]), [
      ["linea", "half", "A medias"],
      ["detalle", "new", "Nueva"],
      ["mayor", "ok", "Hecha"],
      ["reparto", "ok", "4 de 6"],
    ]);
    assert.deepEqual([diarias?.done, diarias?.total], [2, 4]);
    assert.equal(diarias?.line, "Te faltan dos (una a medias). Cierran en 9 h 12 min");
    // FIL-88: with only the half-played one left, it says so.
    assert.equal(diariasOf([diaria("mayor", "played"), diaria("linea", "half")], "9 h")?.line, "Te falta terminar una. Cierran en 9 h");
  });

  it("says how many are left, or that the day is done", () => {
    assert.equal(diariasOf([diaria("a", "new"), diaria("b", "new"), diaria("c", "played")], "40 min")?.line, "Te faltan dos. Cierran en 40 min");
    assert.equal(diariasOf([diaria("a", "new"), diaria("c", "played")], "40 min")?.line, "Te falta una. Cierran en 40 min");
    assert.equal(diariasOf([diaria("a", "played"), diaria("c", "played")], "3 h 1 min")?.line, "Jugaste las dos. Vuelven en 3 h 1 min");
  });
});

describe("para empezar (FIL-I85-6)", () => {
  it("shows three steps to an account with nothing, the done ones ticked and counted", () => {
    const empezar = empezarOf({ platforms: "Netflix y Max", year: 2026, hasTop: false, tandaEver: false });
    assert.equal(empezar?.eyebrow, "Para empezar · 1 de 3");
    assert.deepEqual(empezar?.pasos.map((paso) => [paso.title, paso.done, paso.href]), [
      ["Elige tus plataformas", true, "/perfil#plataformas"],
      ["Marca lo mejor de 2026", false, "/cine/mejor/2026"],
      ["Juega tu primera tanda", false, "/extras/tanda"],
    ]);
    assert.equal(empezar?.pasos[0]!.line, "Listo: Netflix y Max");
  });

  it("counts what was marked in the Bienvenida as the year's step, and stays for the tanda (FIL-144)", () => {
    const empezar = empezarOf({ platforms: "Netflix", year: 2026, hasTop: false, marked: true, tandaEver: false });
    assert.equal(empezar?.eyebrow, "Para empezar · 2 de 3");
    assert.deepEqual([empezar?.pasos[1]!.done, empezar?.pasos[1]!.line], [true, "Listo: ya marcaste las que viste"]);
  });

  it("stays while there are no platforms, even after playing", () => {
    assert.equal(empezarOf({ platforms: "", year: 2026, hasTop: false, tandaEver: true })?.eyebrow, "Para empezar · 1 de 3");
  });

  it("goes away once the account has platforms and has played or built its top", () => {
    assert.equal(empezarOf({ platforms: "Netflix", year: 2026, hasTop: false, tandaEver: true }), null);
    assert.equal(empezarOf({ platforms: "Netflix", year: 2026, hasTop: true, tandaEver: false }), null);
  });
});

describe("one door per thing (FIL-88)", () => {
  const nueva = empezarOf({ platforms: "", year: 2026, hasTop: false, tandaEver: false });
  const yaJugo = empezarOf({ platforms: "", year: 2026, hasTop: false, tandaEver: true });
  const tanda = { answered: 0, total: 5, epoch: { from: 1975, to: 1994 } };
  const avisoTanda = avisoOf({ teToca: [], espera: [], tanda, now });
  const boletos = boletosOf({ tanda: { ...tanda, posters: [] }, diaria: { id: "mayor", name: "Mayor o menor", href: "/extras/mayor-o-menor", state: "new", posters: [] }, estreno: null });

  it("shows a new account the tanda once: in «Para empezar», not in the notice nor in «Hoy»", () => {
    assert.equal(avisoTanda?.kind, "tanda");
    const { aviso, boletos: hoy } = sinRepetir({ empezar: nueva, aviso: avisoTanda, boletos });
    assert.equal(aviso, null);
    assert.deepEqual(hoy?.map((boleto) => boleto.id), ["diaria"]);
  });

  it("keeps the tanda's notice and drops its ticket when «Para empezar» no longer asks for it", () => {
    const { aviso, boletos: hoy } = sinRepetir({ empezar: yaJugo, aviso: avisoTanda, boletos });
    assert.equal(aviso?.kind, "tanda");
    assert.deepEqual(hoy?.map((boleto) => boleto.id), ["diaria"]);
    assert.deepEqual(sinRepetir({ empezar: null, aviso: avisoTanda, boletos }).boletos?.map((boleto) => boleto.id), ["diaria"]);
  });

  it("leaves a reto's notice and the tanda's ticket alone", () => {
    const reto = avisoOf({ teToca: [turno("r1")], espera: [], tanda, now });
    const { aviso, boletos: hoy } = sinRepetir({ empezar: null, aviso: reto, boletos });
    assert.equal(aviso, reto);
    assert.deepEqual(hoy?.map((boleto) => boleto.id), ["tanda", "diaria"]);
  });

  it("drops today's daily from «Hoy» while «Las diarias de hoy» lists them all (FIL-89)", () => {
    const diarias = diariasOf([{ id: "mayor", name: "Mayor o menor", href: "/extras/mayor-o-menor", state: "new" }], "9 h");
    assert.deepEqual(sinRepetir({ empezar: null, aviso: null, boletos, diarias }).boletos?.map((boleto) => boleto.id), ["tanda"]);
    assert.deepEqual(sinRepetir({ empezar: nueva, aviso: avisoTanda, boletos, diarias }).boletos, []);
  });

  it("keeps today's daily in «Hoy» when «Las diarias de hoy» could not be read", () => {
    assert.deepEqual(sinRepetir({ empezar: null, aviso: null, boletos, diarias: null }).boletos?.map((boleto) => boleto.id), ["tanda", "diaria"]);
  });

  it("hides «Hoy» once today's tanda is done", () => {
    const hecha = boletosOf({ tanda: { answered: 5, total: 5, posters: [] }, diaria: { id: "mayor", name: "Mayor o menor", href: "/extras/mayor-o-menor", state: "new", posters: [] }, estreno: null });
    assert.deepEqual(sinRepetir({ empezar: null, aviso: null, boletos: hecha }).boletos, []);
    const aMedias = boletosOf({ tanda: { answered: 2, total: 5, posters: [] }, diaria: null, estreno: null });
    assert.deepEqual(sinRepetir({ empezar: null, aviso: null, boletos: aMedias }).boletos?.map((boleto) => boleto.id), ["tanda"]);
  });

  it("keeps «Hoy» unread (null) as it is, so Reintentar still shows", () => {
    assert.equal(sinRepetir({ empezar: nueva, aviso: null, boletos: null }).boletos, null);
  });

  it("knows which steps «Para empezar» still asks for", () => {
    assert.equal(empezarPide(nueva, "/cine/mejor/2026"), true);
    assert.equal(empezarPide(yaJugo, "/extras/tanda"), false);
    assert.equal(empezarPide(null, "/extras/tanda"), false);
  });
});
