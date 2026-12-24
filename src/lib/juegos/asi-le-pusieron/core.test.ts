import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { peliDe, PELIS_POR_PARTIDA, reparte, entraEnLaBolsa, type FilaBolsa } from "@/lib/juegos/asi-le-pusieron/bolsa";
import { advance, apply, leave, premiosDe, RONDAS, skip, start, tablaDe, TIEMPOS, view, type Estado, type Vista } from "@/lib/juegos/asi-le-pusieron/core";
import { distintoDeVerdad, limpiaInvento, mismoTitulo, normalizaTitulo, parecido } from "@/lib/juegos/asi-le-pusieron/titulos";
import type { Butaca } from "@/lib/juegos/sala/contrato";

/** Made-up films: the tests never depend on the real pool. */
const FILAS: FilaBolsa[] = Array.from({ length: 30 }, (_, index) => [1000 + index, `Aquí ${index}`, `Allá ${index}`, `/p${index}.jpg`, 1990 + index, 5000 - index]);
const BOLSA = FILAS.map(peliDe);

const GENTE: Butaca[] = ["Ana", "Beto", "Caro", "Dani"].map((nombre, seat) => ({ id: `b${seat}`, nombre, critter: seat, seat }));
const [ANA, BETO, CARO, DANI] = GENTE.map((butaca) => butaca.id) as [string, string, string, string];

const T0 = 1_000_000;

const nueva = (gente: Butaca[] = GENTE, seed = 7) => start(gente, seed, reparte(BOLSA, seed)!.contenido, T0);

const vistaDe = <P extends Vista["paso"]>(state: Estado, paso: P, id?: string) => {
  const vista = view(state, id ? { tipo: "butaca", id } : { tipo: "pantalla" });
  assert.equal(vista.paso, paso);
  return vista as Extract<Vista, { paso: P }>;
};

/** Everyone chooses a poster: `bien` get the right one, the rest a wrong one. */
const eligen = (state: Estado, bien: string[], now = T0 + 1) =>
  state.butacas.reduce((actual, butaca) => {
    if (actual.paso !== "elige") return actual;
    const ronda = actual.posters[actual.ronda]!;
    const peli = bien.includes(butaca.id) ? ronda.correcta.id : ronda.opciones.find((opcion) => opcion.id !== ronda.correcta.id)!.id;
    return apply(actual, butaca.id, { t: "elige", ronda: actual.ronda, peli }, now);
  }, state);

/** Plays part one with nobody right and stops at the first invention. */
const aInventar = (state: Estado) => {
  let actual = state;
  for (let ronda = 0; ronda < RONDAS; ronda += 1) actual = skip(eligen(actual, []), T0 + 2);
  assert.equal(actual.paso, "marcador");
  return skip(actual, T0 + 3);
};

const inventan = (state: Estado, textos: Record<string, string>, now = T0 + 10) =>
  Object.entries(textos).reduce((actual, [id, texto]) => apply(actual, id, { t: "inventa", ronda: actual.ronda, texto }, now), state);

const opcionDe = (state: Estado, quien: (opcion: Estado["opciones"][number]) => boolean) => state.opciones.find(quien)!.id;
const vota = (state: Estado, id: string, opcion: string, now = T0 + 20) => apply(state, id, { t: "vota", ronda: state.ronda, opcion }, now);

describe("Así le pusieron · títulos", () => {
  it("accents, capitals and punctuation do not make a different title", () => {
    assert.equal(normalizaTitulo("¡Olvídate de mí!"), "olvidate de mi");
    assert.ok(mismoTitulo("Mad Max: Furia en el camino", "mad max furia en el camino"));
    assert.ok(!mismoTitulo("Mad Max: Furia en el camino", "Mad Max: Furia en la carretera"));
  });

  it("a title in Spain really differs when it is not the Mexican one with something glued on", () => {
    assert.ok(distintoDeVerdad("Rápidos y furiosos", "A todo gas"));
    assert.ok(distintoDeVerdad("Mad Max: Furia en el camino", "Mad Max: Furia en la carretera"));
    assert.ok(!distintoDeVerdad("El Padrino", "El padrino"));
    assert.ok(!distintoDeVerdad("Toy Story", "Toy Story (Juguetes)"));
    assert.equal(parecido("Mi pobre angelito", "Solo en casa"), 0);
  });

  it("an invention is one clean line, and nothing when there are no letters in it", () => {
    assert.equal(limpiaInvento("  Max   el Loco:\nA todo gas ", 60), "Max el Loco: A todo gas");
    assert.equal(limpiaInvento("¡¡!!", 60), null);
    assert.equal(limpiaInvento("x".repeat(80), 60)?.length, 60);
    assert.equal(limpiaInvento(42, 60), null);
  });

  it("the pool keeps a film only with a poster and a title in Spain that is neither the Mexican one nor the original", () => {
    assert.ok(entraEnLaBolsa({ mx: "Mi pobre angelito", es: "Solo en casa", original: "Home Alone", poster: "/a.jpg" }));
    assert.ok(!entraEnLaBolsa({ mx: "Tiempos violentos", es: "Pulp Fiction", original: "Pulp Fiction", poster: "/a.jpg" }));
    assert.ok(!entraEnLaBolsa({ mx: "Tiburón", es: "Tiburón", original: "Jaws", poster: "/a.jpg" }));
    assert.ok(!entraEnLaBolsa({ mx: "Mi pobre angelito", es: null, original: "Home Alone", poster: "/a.jpg" }));
    assert.ok(!entraEnLaBolsa({ mx: "Mi pobre angelito", es: "Solo en casa", original: "Home Alone", poster: null }));
  });
});

describe("Así le pusieron · la bolsa", () => {
  it("deals the same films for the same seed, none twice", () => {
    const una = reparte(BOLSA, 5)!;
    assert.deepEqual(una, reparte(BOLSA, 5));
    assert.notDeepEqual(una.usados, reparte(BOLSA, 6)!.usados);
    const todas = [...una.contenido.posters.flatMap((ronda) => [ronda.correcta, ...ronda.otras]), ...una.contenido.inventos].map((peli) => peli.id);
    assert.equal(todas.length, PELIS_POR_PARTIDA);
    assert.equal(new Set(todas).size, PELIS_POR_PARTIDA);
    assert.equal(una.usados.length, RONDAS * 2);
  });

  it("leaves the films the room already saw for later, and says so when the pool is too small", () => {
    const una = reparte(BOLSA, 5)!;
    const otra = reparte(BOLSA, 5, una.usados)!;
    assert.ok(otra.usados.every((id) => !una.usados.includes(id)));
    // With everything seen there is nothing fresh: it deals anyway.
    assert.equal(reparte(BOLSA, 5, BOLSA.map((peli) => peli.id))!.usados.length, RONDAS * 2);
    assert.equal(reparte(BOLSA.slice(0, PELIS_POR_PARTIDA - 1), 5), null);
  });
});

describe("Así le pusieron · primera parte", () => {
  it("starts on the first title with a deadline, and the state is plain JSON", () => {
    const state = nueva();
    assert.equal(state.paso, "elige");
    assert.equal(state.hasta, T0 + TIEMPOS.elige);
    assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
    assert.deepEqual(tablaDe(state).map((fila) => fila.puntos), [0, 0, 0, 0]);
  });

  it("the screen shows the title in Spain and no posters; a phone gets four and never which one is right", () => {
    const state = nueva();
    const pantalla = vistaDe(state, "elige");
    assert.equal(pantalla.es, state.posters[0]!.correcta.es);
    assert.deepEqual(pantalla.opciones, []);
    const ana = vistaDe(state, "elige", ANA);
    assert.equal(ana.opciones.length, 4);
    assert.ok(!JSON.stringify(ana).includes("correcta"));
    assert.ok(ana.opciones.every((opcion) => !("es" in opcion)));
    assert.equal(ana.reloj?.hasta, T0 + TIEMPOS.elige);
  });

  it("a choice can change while the round is open, and nobody sees anyone else's", () => {
    const state = nueva();
    const [primera, segunda] = state.posters[0]!.opciones as unknown as [{ id: string }, { id: string }];
    const una = apply(state, ANA, { t: "elige", ronda: 0, peli: primera.id }, T0 + 1);
    const dos = apply(una, ANA, { t: "elige", ronda: 0, peli: segunda.id }, T0 + 2);
    assert.equal(vistaDe(dos, "elige", ANA).mia, segunda.id);
    assert.equal(vistaDe(dos, "elige", BETO).mia, null);
    assert.deepEqual(vistaDe(dos, "elige").listos, [ANA]);
    assert.equal(vistaDe(dos, "elige").faltan, 3);
    assert.ok(!JSON.stringify(view(dos, { tipo: "butaca", id: BETO })).includes(`"mia":"${segunda.id}"`));
  });

  it("closes when everyone chose: one point for the right poster, nothing for speed", () => {
    const revela = eligen(nueva(), [ANA, CARO]);
    const vista = vistaDe(revela, "revela-poster");
    assert.deepEqual(vista.atinaron, [ANA, CARO]);
    assert.deepEqual(vista.fallaron, [BETO, DANI]);
    assert.deepEqual(revela.gano, { [ANA]: 1, [BETO]: 0, [CARO]: 1, [DANI]: 0 });
    assert.equal(vista.correcta.id, revela.posters[0]!.correcta.id);
    assert.equal(vista.sigue, "Siguiente");
  });

  it("actions that do not count return the very same state", () => {
    const state = nueva();
    const peli = state.posters[0]!.opciones[0]!.id;
    assert.equal(apply(state, "nadie", { t: "elige", ronda: 0, peli }, T0 + 1), state);
    assert.equal(apply(state, ANA, { t: "elige", ronda: 1, peli }, T0 + 1), state);
    assert.equal(apply(state, ANA, { t: "elige", ronda: 0, peli: "otra" }, T0 + 1), state);
    assert.equal(apply(state, ANA, { t: "vota", ronda: 0, opcion: "o0" }, T0 + 1), state);
    assert.equal(apply(state, ANA, { t: "elige", ronda: 0, peli }, T0 + TIEMPOS.elige), state, "late");
    for (const basura of [null, 7, "elige", {}, { t: "elige" }, { t: 3, ronda: 0 }, []]) assert.equal(apply(state, ANA, basura, T0 + 1), state);
  });

  it("the clock closes a round nobody finished, once", () => {
    const state = apply(nueva(), ANA, { t: "elige", ronda: 0, peli: nueva().posters[0]!.correcta.id }, T0 + 1);
    assert.equal(advance(state, T0 + TIEMPOS.elige - 1), state);
    const tarde = T0 + TIEMPOS.elige + 5_000;
    const revela = advance(state, tarde);
    assert.equal(revela.paso, "revela-poster");
    assert.equal(revela.puntos[ANA], 1);
    assert.equal(revela.hasta, tarde + TIEMPOS["revela-poster"]);
    assert.equal(advance(revela, tarde), revela, "idempotent");
  });

  it("the organizer's button moves on only where people are looking", () => {
    const state = nueva();
    assert.equal(skip(state, T0 + 1), state);
    const revela = eligen(state, [ANA]);
    const otra = skip(revela, T0 + 2);
    assert.equal(otra.paso, "elige");
    assert.equal(otra.ronda, 1);
    assert.deepEqual(otra.elecciones, {});
  });

  it("after four titles comes the scoreboard, then the inventions", () => {
    let state = nueva();
    for (let ronda = 0; ronda < RONDAS; ronda += 1) state = skip(eligen(state, ronda < 3 ? [BETO] : [BETO, DANI]), T0 + 2);
    const marcador = vistaDe(state, "marcador");
    assert.equal(marcador.titulo, "Ahora les toca inventar");
    assert.deepEqual(marcador.tabla, [
      { id: BETO, puntos: 4 },
      { id: DANI, puntos: 1 },
      { id: ANA, puntos: 0 },
      { id: CARO, puntos: 0 },
    ]);
    assert.equal(marcador.sigue, "A inventar");
    const inventa = skip(state, T0 + 3);
    assert.equal(inventa.paso, "inventa");
    assert.equal(inventa.parte, 2);
    assert.equal(inventa.ronda, 0);
  });
});

describe("Así le pusieron · segunda parte", () => {
  it("the real title never reaches a phone while people write or vote", () => {
    const state = aInventar(nueva());
    const real = state.inventos[0]!.es;
    assert.ok(!JSON.stringify(view(state, { tipo: "butaca", id: ANA })).includes(real));
    assert.ok(!JSON.stringify(view(state, { tipo: "pantalla" })).includes(real));
    const votando = inventan(state, { [ANA]: "Uno", [BETO]: "Dos", [CARO]: "Tres", [DANI]: "Cuatro" });
    const vista = vistaDe(votando, "vota", ANA);
    assert.ok(vista.opciones.every((opcion) => !("real" in opcion) && !("autores" in opcion)));
    assert.equal(vista.opciones.filter((opcion) => opcion.mia).length, 1);
    assert.equal(vista.opciones.length, 5);
  });

  it("whoever types the real title is told so and writes another", () => {
    const state = aInventar(nueva());
    const real = state.inventos[0]!.es;
    const dicho = inventan(state, { [ANA]: `  ${real.toUpperCase()}!! ` });
    const vista = vistaDe(dicho, "inventa", ANA);
    assert.equal(vista.aviso, "real");
    assert.equal(vista.mio, null);
    assert.equal(vistaDe(dicho, "inventa", BETO).aviso, null);
    assert.deepEqual(vistaDe(dicho, "inventa").listos, []);
    const otra = inventan(dicho, { [ANA]: "Otro título" });
    assert.equal(vistaDe(otra, "inventa", ANA).aviso, null);
    assert.equal(vistaDe(otra, "inventa", ANA).mio, "Otro título");
    // Once sent it stays.
    assert.equal(inventan(otra, { [ANA]: "Me arrepentí" }), otra);
  });

  it("nobody votes for their own, equal inventions are one option and both authors score", () => {
    const votando = inventan(aInventar(nueva()), { [ANA]: "A todo gas", [BETO]: "a todo  gas!", [CARO]: "Furia total", [DANI]: "Sin frenos" });
    assert.equal(votando.paso, "vota");
    assert.equal(votando.opciones.length, 4, "three inventions and the real one");
    const junta = opcionDe(votando, (opcion) => opcion.autores.length === 2);
    const real = opcionDe(votando, (opcion) => opcion.real);
    assert.equal(vota(votando, ANA, junta), votando, "her own");
    assert.equal(vota(votando, BETO, junta), votando, "his own too");
    assert.equal(vota(votando, ANA, "o99"), votando);
    let state = vota(votando, ANA, real);
    assert.equal(vota(state, ANA, opcionDe(votando, (opcion) => opcion.autores.includes(CARO))), state, "one vote");
    state = vota(state, BETO, opcionDe(votando, (opcion) => opcion.autores.includes(CARO)));
    state = vota(state, CARO, junta);
    assert.deepEqual(vistaDe(state, "vota").listos, [ANA, BETO, CARO]);
    state = vota(state, DANI, junta);
    assert.equal(state.paso, "revela-invento");
    // Ana: 2 for the real one + 2 who fell for hers. Beto: the same 2 who fell. Caro: Beto fell. Dani: nothing.
    assert.deepEqual(state.gano, { [ANA]: 4, [BETO]: 2, [CARO]: 1, [DANI]: 0 });
    const vista = vistaDe(state, "revela-invento", DANI);
    assert.deepEqual(vista.opciones.find((opcion) => opcion.id === junta)?.votos, [CARO, DANI]);
    assert.deepEqual(vista.opciones.find((opcion) => opcion.real)?.votos, [ANA]);
    assert.equal(vista.voto, junta);
    assert.deepEqual(state.cuenta[ANA], { posters: 0, hallo: 1, engano: 2, cayo: 0 });
    assert.deepEqual(state.cuenta[DANI], { posters: 0, hallo: 0, engano: 0, cayo: 1 });
  });

  it("when the clock runs out, the round goes on with what was written", () => {
    const state = inventan(aInventar(nueva()), { [ANA]: "Uno", [BETO]: "Dos" });
    assert.equal(state.paso, "inventa");
    const votando = advance(state, state.hasta!);
    assert.equal(votando.paso, "vota");
    assert.equal(votando.opciones.length, 3);
    // Caro and Dani wrote nothing and still vote; nobody answers and the clock closes it.
    assert.equal(vistaDe(votando, "vota", CARO).puedo, true);
    const revela = advance(votando, votando.hasta!);
    assert.equal(revela.paso, "revela-invento");
    assert.deepEqual(revela.gano, { [ANA]: 0, [BETO]: 0, [CARO]: 0, [DANI]: 0 });
  });

  it("with nothing to choose from there is no vote: the real title comes out", () => {
    const state = aInventar(nueva());
    const nadie = advance(state, state.hasta!);
    assert.equal(nadie.paso, "revela-invento");
    assert.equal(vistaDe(nadie, "revela-invento").opciones.length, 1);
    // One invention only: its author has nothing to choose, the rest do.
    const uno = advance(inventan(state, { [ANA]: "Uno" }), state.hasta!);
    assert.equal(uno.paso, "vota");
    assert.equal(vistaDe(uno, "vota", ANA).puedo, false);
    assert.equal(vistaDe(uno, "vota", BETO).puedo, true);
    assert.equal(vistaDe(uno, "vota").faltan, 3);
  });

  it("the scoreboard comes back before the last round, which counts double", () => {
    let state = aInventar(nueva());
    for (let ronda = 0; ronda < RONDAS; ronda += 1) {
      assert.equal(state.paso, "inventa");
      assert.equal(state.ronda, ronda);
      assert.equal(vistaDe(state, "inventa").doble, ronda === 3);
      state = inventan(state, { [ANA]: "Uno", [BETO]: "Dos", [CARO]: "Tres", [DANI]: "Cuatro" });
      const real = opcionDe(state, (opcion) => opcion.real);
      const deAna = opcionDe(state, (opcion) => opcion.autores.includes(ANA));
      state = [BETO, CARO, DANI].reduce((actual, id) => vota(actual, id, id === BETO ? real : deAna), vota(state, ANA, real));
      assert.equal(state.paso, "revela-invento");
      const vale = ronda === 3 ? 2 : 1;
      assert.deepEqual(state.gano, { [ANA]: 4 * vale, [BETO]: 2 * vale, [CARO]: 0, [DANI]: 0 });
      assert.equal(vistaDe(state, "revela-invento").sigue, ronda === 3 ? "Ver quién ganó" : ronda === 2 ? "Ver el marcador" : "Siguiente");
      state = skip(state, T0 + 30);
      if (ronda === 2) {
        const marcador = vistaDe(state, "marcador");
        assert.equal(marcador.titulo, "Falta una y vale doble");
        assert.equal(marcador.sigue, "Jugar la última");
        state = skip(state, T0 + 31);
      }
    }
    const final = vistaDe(state, "final");
    assert.equal(final.fin, true);
    assert.equal(final.reloj, null);
    assert.deepEqual(final.ganadores, [ANA]);
    assert.deepEqual(final.tabla.map((fila) => [fila.id, fila.puntos, fila.lugar]), [
      [ANA, 20, 1],
      [BETO, 10, 2],
      [CARO, 0, 3],
      [DANI, 0, 3],
    ]);
    assert.equal(skip(state, T0 + 40), state);
    assert.equal(advance(state, T0 + 10 ** 9), state);
  });

  it("everyone takes an award home, from what the partida counted", () => {
    const state = nueva();
    const contado: Estado = {
      ...state,
      puntos: { [ANA]: 9, [BETO]: 9, [CARO]: 3, [DANI]: 0 },
      cuenta: {
        [ANA]: { posters: 2, hallo: 3, engano: 4, cayo: 0 },
        [BETO]: { posters: 4, hallo: 4, engano: 1, cayo: 0 },
        [CARO]: { posters: 1, hallo: 0, engano: 0, cayo: 4 },
        [DANI]: { posters: 0, hallo: 0, engano: 0, cayo: 0 },
      },
    };
    assert.deepEqual(
      premiosDe(contado).map((fila) => [fila.id, fila.lugar, fila.premio, fila.razonEl]),
      [
        [ANA, 1, "Boca de oro", "le creyeron 4 veces"],
        [BETO, 1, "Detector de mentiras", "halló el título de verdad 4 veces"],
        [CARO, 3, "Ojo de cartelera", "reconoció 1 película"],
        [DANI, 4, "Buen público", "jugó hasta el final"],
      ],
    );
    assert.deepEqual(vistaDe({ ...contado, paso: "final", hasta: null }, "final").ganadores, [ANA, BETO]);
  });
});

describe("Así le pusieron · gente que se va o llega tarde", () => {
  it("nobody waits for a person who left", () => {
    const state = eligen(nueva(), []);
    const otra = skip(state, T0 + 2);
    const sinDani = [ANA, BETO, CARO].reduce((actual, id) => apply(actual, id, { t: "elige", ronda: 1, peli: actual.posters[1]!.correcta.id }, T0 + 3), otra);
    assert.equal(sinDani.paso, "elige", "Dani is still expected");
    const fuera = leave(sinDani, DANI, T0 + 4);
    assert.equal(fuera.paso, "revela-poster");
    assert.equal(leave(fuera, DANI, T0 + 5), fuera);
    assert.equal(leave(fuera, "nadie", T0 + 5), fuera);
    assert.deepEqual(vistaDe(fuera, "revela-poster").fallaron, []);
    // What they do afterwards does not count.
    const siguiente = skip(fuera, T0 + 6);
    assert.equal(apply(siguiente, DANI, { t: "elige", ronda: 2, peli: siguiente.posters[2]!.correcta.id }, T0 + 7), siguiente);
  });

  it("someone who is not in the partida sees it without playing", () => {
    const state = nueva();
    const vista = vistaDe(state, "elige", "tarde");
    assert.equal(vista.juega, false);
    assert.deepEqual(vista.opciones, []);
    assert.equal(vistaDe(state, "elige", ANA).juega, true);
  });
});
