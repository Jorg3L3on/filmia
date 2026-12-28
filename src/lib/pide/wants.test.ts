import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fitsWants, NO_WANTS, readWants } from "@/lib/pide/wants";

const minutes = (text: string, history: string[] = []) => readWants(text, history).maxMinutes;
const genres = (text: string, history: string[] = []) => readWants(text, history).genres;

describe("pide · what a request says of length", () => {
  it("reads «corta» and its ways of being said as an hour and a half", () => {
    for (const text of ["una comedia corta para hoy", "Corta, menos de hora y media", "algo cortito", "algo breve", "una película corta con Adam Sandler", "pelis cortas de terror", "algo muy corto"]) {
      assert.equal(minutes(text), 90, text);
    }
  });

  it("reads a limit said in hours or minutes", () => {
    const said: Array<[string, number]> = [
      ["menos de 2 horas", 120],
      ["que no dure más de dos horas", 120],
      ["máximo 100 minutos", 100],
      ["tengo una hora y media", 90],
      ["tengo solo 80 min", 80],
      ["hasta 1h 45", 105],
      ["de menos de una hora y cuarto", 75],
      ["corta, de menos de 80 minutos", 80],
    ];
    for (const [text, limit] of said) assert.equal(minutes(text), limit, text);
  });

  it("does not see a limit where there is none", () => {
    for (const text of ["", "sorpréndeme", "que no sea corta", "no tan corta", "la de la chava que corta con su novio", "se corta el pelo", "una vida corta el destino", "de corta edad", "una serie con capítulos de menos de 30 minutos", "algo de los 90", "una larga"]) {
      assert.equal(minutes(text), null, text);
    }
  });

  it("a refine adjusts it: keeps it, tightens it or lifts it", () => {
    assert.equal(minutes("más reciente", ["una comedia corta"]), 90);
    assert.equal(minutes("Más corta", ["una de guerra"]), 110);
    assert.equal(minutes("Más corta", ["una comedia corta"]), 90);
    assert.equal(minutes("ahora una más larga", ["una comedia corta"]), null);
    assert.equal(minutes("otra cosa totalmente", ["una comedia corta"]), null);
  });
});

describe("pide · what a request says of genre", () => {
  it("reads the genres people name", () => {
    const said: Array<[string, string[]]> = [
      ["una comedia corta para hoy", ["comedia"]],
      ["Para reír sin pensar", ["comedia"]],
      ["Pide algo: suspenso", ["suspenso"]],
      ["comedia romántica", ["comedia", "romance"]],
      ["algo de ciencia ficción", ["ciencia ficción"]],
      ["no sé qué ver quiero una comedia", ["comedia"]],
      ["no quiero drama sino comedia", ["comedia"]],
      ["una de terror, nada de comedia", ["terror"]],
    ];
    for (const [text, names] of said) assert.deepEqual(genres(text), names, text);
  });

  it("a genre they refuse is not one they ask for", () => {
    for (const text of ["sin terror", "que no sea comedia", "nada de drama", "Una joya que casi nadie conoce", "la guerra de las galaxias"]) assert.deepEqual(genres(text), [], text);
  });

  it("a refine keeps it, changes it or drops it", () => {
    assert.deepEqual(genres("Más ligera", ["una comedia"]), ["comedia"]);
    assert.deepEqual(genres("mejor de terror", ["una comedia"]), ["terror"]);
    assert.deepEqual(genres("que no sea comedia", ["una comedia"]), []);
  });
});

describe("pide · does a title fit", () => {
  const film = (runtimeMinutes: number | null, ...genreIds: number[]) => ({ runtimeMinutes, genreIds });
  const short = readWants("una comedia corta para hoy");

  it("a minute over is over; a series is not measured", () => {
    assert.equal(fitsWants(short, "MOVIE", film(90, 35)), true);
    assert.equal(fitsWants(short, "MOVIE", film(91, 35)), false);
    assert.equal(fitsWants(short, "SERIES", film(120, 35)), true);
  });

  it("the comedy leads the drama, or they asked for both", () => {
    assert.equal(fitsWants(short, "MOVIE", film(80, 37, 18, 35)), false);
    assert.equal(fitsWants(short, "MOVIE", film(80, 80, 35, 28)), true);
    assert.equal(fitsWants(short, "MOVIE", film(80, 35, 18)), true);
    assert.equal(fitsWants(readWants("un drama con comedia"), "MOVIE", film(80, 18, 35)), true);
  });

  it("two genres are both wanted, unless they say «o»", () => {
    assert.equal(fitsWants(readWants("comedia romántica"), "MOVIE", film(100, 35)), false);
    assert.equal(fitsWants(readWants("comedia o terror"), "MOVIE", film(100, 27)), true);
  });

  it("what Filmia does not know is not held against a title", () => {
    assert.equal(fitsWants(short, "MOVIE", film(null)), true);
    assert.equal(fitsWants(readWants("algo de terror"), "SERIES", film(null, 18)), true);
    assert.equal(fitsWants(NO_WANTS, "MOVIE", film(300, 99)), true);
  });
});
