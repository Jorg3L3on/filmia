import type { Butaca, JuegoRegistrado, VistaBase } from "@/lib/juegos/sala/contrato";

/**
 * The game room (FIL-107), pure: who may come in, who has the advance button and how the room's
 * one row moves from the lobby to a game and back. No I/O here; `store.ts` reads and writes.
 *
 * A room is opened by someone with an account on the screen everybody looks at. People come in on
 * their phones with the code and a name, without an account. Whoever opened it plays only if they
 * come in from their own phone, signed in to the same account: then the advance button is on that
 * phone; otherwise it stays on the shared screen.
 */

/** A room is two people or more; each game says how many it takes (FIL-124). */
export const SALA_MINIMO = 2;
export const SALA_MAXIMO = 8;
export const NOMBRE_MAXIMO = 18;
/** How many monstruitos there are to choose from (`src/components/juegos/monstruitos`). */
export const SALA_CRITTERS = 30;
/** A room lives this long after it was opened or after its last partida started. */
export const SALA_VIDA_MS = 4 * 60 * 60 * 1000;
/** Content ids remembered so «Otra partida» deals other films. */
export const VISTOS_MAXIMO = 240;

/** «sala»: people are coming in. «menu»: the organizer chooses a game. «juego»: a partida. */
export type Fase = "sala" | "menu" | "juego";

export type Sala = {
  id: string;
  clave: string;
  hostUserId: string;
  fase: Fase;
  juego: string | null;
  /** The game's state, as its module left it. */
  estado: unknown;
  version: number;
  /** Seat ids in the current partida; whoever came in later waits for the next one. */
  jugadores: string[];
  vistos: string[];
  partidas: number;
  /** Milliseconds. */
  expira: number;
};

/** A seat as the room keeps it. `fuera`: they left in the middle of a partida. */
export type Asiento = Butaca & { userId: string | null; fuera: boolean };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the room holds games of any shape
export type Juego = JuegoRegistrado<any, any, any, any>;

export type Resultado<T> = { ok: true; sala: T } | { ok: false; error: string };

/**
 * Room codes are short words anyone can say out loud across a living room: four letters, no
 * accents, no ñ, nothing rude.
 */
export const CLAVES = [
  "PUMA", "GATO", "LOBO", "FOCA", "PATO", "RANA", "SAPO", "TORO", "MONO", "VACA",
  "CABO", "DADO", "FARO", "LAGO", "LUNA", "MAPA", "MESA", "NUBE", "OLAS", "PALA",
  "PERA", "PINO", "RAYO", "ROCA", "ROSA", "TACO", "TREN", "VASO", "VELA", "HADA",
  "HILO", "HOJA", "ISLA", "JADE", "KIWI", "LIMA", "LOTO", "MIEL", "MORA", "NIDO",
  "NOTA", "ONDA", "POLO", "RAMA", "REMO", "RISA", "TELA", "TIZA", "TUBO", "UVAS",
  "COCO", "CUBO", "DUNA", "FILA", "FOCO", "GOMA", "GOTA", "HUMO", "LAVA", "LIRA",
  "LUPA", "MAGO", "MIMO", "MOTO", "NAVE", "OBOE", "OLLA", "PICO", "PILA", "PIPA",
  "POZO", "RUTA", "SEDA", "SODA", "TAPA", "TIPI", "TUNA", "YOYO", "ZOOM", "ARCO",
  "AULA", "BOLA", "BOTA", "CAJA", "CAPA", "CASA", "CENA", "CIMA", "COPA", "DAMA",
  "DEDO", "DIEZ", "FAMA", "GALA", "GIRO", "IDEA", "JUGO", "KILO", "LEMA", "LIGA",
  "LOMA", "META", "MODA", "MURO", "NATA", "NOVA", "ONCE", "OCHO", "PASO", "PISO",
  "PLAN", "CINE", "TOMA", "FOTO", "CLIP", "SAGA", "CAMA", "COLA", "DATO", "LADO",
];

const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

/** A free code: a word while there are any, four letters otherwise. `random` gives [0, 1). */
export const nuevaClave = (random: () => number, ocupadas: ReadonlySet<string> = new Set()) => {
  const libres = CLAVES.filter((clave) => !ocupadas.has(clave));
  if (libres.length > 0) return libres[Math.floor(random() * libres.length)]!;
  for (let intento = 0; intento < 50; intento += 1) {
    const clave = Array.from({ length: 4 }, () => LETRAS[Math.floor(random() * LETRAS.length)]).join("");
    if (!ocupadas.has(clave)) return clave;
  }
  return null;
};

/** What someone typed as a code: four letters in capitals, or null. */
export const limpiaClave = (input: unknown) => {
  if (typeof input !== "string") return null;
  const clave = input.trim().toUpperCase();
  return /^[A-Z]{4}$/.test(clave) ? clave : null;
};

/** A person's name as the room shows it, or null when there is nothing left of it. */
export const limpiaNombre = (input: unknown) => {
  if (typeof input !== "string") return null;
  const nombre = [...input.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim()].slice(0, NOMBRE_MAXIMO).join("").trim();
  return nombre.length > 0 ? nombre : null;
};

const igual = (a: string, b: string) => a.localeCompare(b, "es", { sensitivity: "base" }) === 0;

/** The people in the room right now. */
export const presentes = (asientos: readonly Asiento[]) => asientos.filter((asiento) => !asiento.fuera);

/** The lowest free place, or null when the room is full. */
export const asientoLibre = (asientos: readonly Asiento[]) => {
  const tomados = new Set(asientos.map((asiento) => asiento.seat));
  for (let seat = 0; seat < SALA_MAXIMO; seat += 1) if (!tomados.has(seat)) return seat;
  return null;
};

/** The monstruito someone asked for, or the first nobody has. */
export const critterLibre = (asientos: readonly Asiento[], pedido: unknown, cuantos: number) => {
  const tomados = new Set(asientos.map((asiento) => asiento.critter));
  if (typeof pedido === "number" && Number.isInteger(pedido) && pedido >= 0 && pedido < cuantos && !tomados.has(pedido)) return pedido;
  for (let critter = 0; critter < cuantos; critter += 1) if (!tomados.has(critter)) return critter;
  return 0;
};

/** Whether a new person may come in, and where they would sit. */
export const puedeEntrar = (sala: Sala, asientos: readonly Asiento[], input: { nombre: unknown; critter?: unknown }, cuantosCritters: number, now: number): { ok: true; nombre: string; seat: number; critter: number } | { ok: false; error: string } => {
  if (caduco(sala, now)) return { ok: false, error: "Esta sala ya cerró. Pide que abran otra." };
  const nombre = limpiaNombre(input.nombre);
  if (!nombre) return { ok: false, error: "Escribe tu nombre para entrar." };
  if (presentes(asientos).some((asiento) => igual(asiento.nombre, nombre))) return { ok: false, error: "Ya hay alguien con ese nombre. Escribe otro." };
  const seat = asientoLibre(asientos);
  if (seat == null) return { ok: false, error: `La sala está llena: caben ${SALA_MAXIMO}.` };
  return { ok: true, nombre, seat, critter: critterLibre(asientos, input.critter, cuantosCritters) };
};

export const caduco = (sala: Pick<Sala, "expira">, now: number) => now >= sala.expira;

/**
 * Who has the advance button: the phone of whoever opened the room, when they came in signed in to
 * their account; the shared screen otherwise.
 */
export const quienManda = (sala: Pick<Sala, "hostUserId">, asientos: readonly Asiento[]): string | "pantalla" =>
  presentes(asientos).find((asiento) => asiento.userId != null && asiento.userId === sala.hostUserId)?.id ?? "pantalla";

/** The shared screen (the organizer's session) may always give orders; a phone only when it has the button. */
export const puedeMandar = (sala: Pick<Sala, "hostUserId">, asientos: readonly Asiento[], quien: { userId?: string | null; butacaId?: string | null }) =>
  (quien.userId != null && quien.userId === sala.hostUserId) ||
  (quien.butacaId != null && asientos.some((asiento) => asiento.id === quien.butacaId) && quien.butacaId === quienManda(sala, asientos));

const butacaDe = ({ id, nombre, critter, seat }: Asiento): Butaca => ({ id, nombre, critter, seat });

/** The seats a game is dealt: the people present, in the order of their places. */
export const butacasDe = (asientos: readonly Asiento[]): Butaca[] =>
  presentes(asientos)
    .slice()
    .sort((a, b) => a.seat - b.seat)
    .map(butacaDe);

/**
 * How many people «Ya estamos todos» waits for: as many as the game the room was opened for takes,
 * or, in a room with the whole menu, as many as the game that takes the fewest.
 */
export const minimoDe = (sala: Pick<Sala, "juego">, juegos: readonly Juego[]) => {
  const suyo = juegos.find((cada) => cada.id === sala.juego);
  const pide = suyo ? suyo.minimo : Math.min(...juegos.map((cada) => cada.minimo));
  return Number.isFinite(pide) ? Math.max(SALA_MINIMO, pide) : SALA_MINIMO;
};

/** «Ya estamos todos»: to the menu, or straight to the game the room was opened for. */
export const listos = (sala: Sala, asientos: readonly Asiento[], juegos: readonly Juego[]): { ok: true; paso: "menu" } | { ok: true; paso: "empieza"; juego: Juego } | { ok: false; error: string } => {
  if (sala.fase !== "sala") return { ok: false, error: "La sala ya empezó." };
  const cuantos = presentes(asientos).length;
  const minimo = minimoDe(sala, juegos);
  if (cuantos < minimo) return { ok: false, error: `Faltan personas: se juega desde ${numero(minimo)}.` };
  const juego = juegos.find((cada) => cada.id === sala.juego);
  return juego ? { ok: true, paso: "empieza", juego } : { ok: true, paso: "menu" };
};

export const alMenu = (sala: Sala): Sala => ({ ...sala, fase: "menu", juego: null, estado: null, jugadores: [], version: sala.version + 1 });

/** Whether a partida of `juego` may start now. */
export const puedeEmpezar = (sala: Sala, asientos: readonly Asiento[], juego: Juego, now: number): { ok: true } | { ok: false; error: string } => {
  if (caduco(sala, now)) return { ok: false, error: "Esta sala ya cerró. Abre otra." };
  const cuantos = presentes(asientos).length;
  if (cuantos < Math.max(SALA_MINIMO, juego.minimo)) return { ok: false, error: `Faltan personas: ${juego.nombre} se juega desde ${numero(Math.max(SALA_MINIMO, juego.minimo))}.` };
  if (cuantos > Math.min(SALA_MAXIMO, juego.maximo)) return { ok: false, error: `Son demasiados para ${juego.nombre}: caben ${Math.min(SALA_MAXIMO, juego.maximo)}.` };
  if (sala.fase === "juego" && !terminado(sala, juego)) return { ok: false, error: "Hay una partida en curso." };
  return { ok: true };
};

const NUMEROS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho"];
/** A count of people as it is said: «tres». */
export const numero = (n: number) => NUMEROS[n] ?? String(n);

/** A partida starts: the game deals its first state to the people present. */
export const empezar = (sala: Sala, asientos: readonly Asiento[], juego: Juego, input: { contenido: unknown; usados: readonly string[]; seed: number }, now: number): Sala => {
  const butacas = butacasDe(asientos);
  return {
    ...sala,
    fase: "juego",
    juego: juego.id,
    estado: juego.modulo.start(butacas, input.seed, input.contenido, now),
    jugadores: butacas.map((butaca) => butaca.id),
    vistos: [...sala.vistos, ...input.usados].slice(-VISTOS_MAXIMO),
    partidas: sala.partidas + 1,
    version: sala.version + 1,
    expira: now + SALA_VIDA_MS,
  };
};

const conEstado = (sala: Sala, estado: unknown): Sala | null => (estado === sala.estado ? null : { ...sala, estado, version: sala.version + 1 });

const enJuego = (sala: Sala, juego: Juego | undefined): juego is Juego => sala.fase === "juego" && juego != null && juego.id === sala.juego && sala.estado != null;

/** The clock moved: the game's next state when a deadline passed, null when nothing changes. */
export const avanzar = (sala: Sala, juego: Juego | undefined, now: number): Sala | null => {
  if (!enJuego(sala, juego)) return null;
  return conEstado(sala, juego.modulo.advance(sala.estado, now));
};

/** One person's move. Deadlines that already passed count first, so a late answer is late. */
export const jugar = (sala: Sala, juego: Juego | undefined, butacaId: string, accion: unknown, now: number): Sala | null => {
  if (!enJuego(sala, juego) || !sala.jugadores.includes(butacaId)) return null;
  const alDia = avanzar(sala, juego, now) ?? sala;
  return conEstado(alDia, juego.modulo.apply(alDia.estado, butacaId, accion, now)) ?? (alDia === sala ? null : alDia);
};

/** The organizer's advance button. */
export const seguir = (sala: Sala, juego: Juego | undefined, now: number): Sala | null => {
  if (!enJuego(sala, juego) || !juego.modulo.skip) return null;
  const alDia = avanzar(sala, juego, now) ?? sala;
  return conEstado(alDia, juego.modulo.skip(alDia.estado, now)) ?? (alDia === sala ? null : alDia);
};

/** Someone left in the middle of a partida: the game stops waiting for them. */
export const salir = (sala: Sala, juego: Juego | undefined, butacaId: string, now: number): Sala | null => {
  if (!enJuego(sala, juego) || !juego.modulo.leave || !sala.jugadores.includes(butacaId)) return null;
  return conEstado(sala, juego.modulo.leave(sala.estado, butacaId, now));
};

/** Whether the partida is over, as the game's own view says. */
export const terminado = (sala: Sala, juego: Juego | undefined) => {
  if (!enJuego(sala, juego)) return false;
  return (juego.modulo.view(sala.estado, { tipo: "pantalla" }) as VistaBase).fin === true;
};

/** What the organizer may order. `version` is the one their screen showed, so a double tap moves one step. */
export type Orden =
  | { t: "listos" }
  | { t: "juego"; id: string }
  | { t: "sigue"; version: number }
  | { t: "otra" }
  | { t: "menu" }
  | { t: "saca"; butaca: string };

export const esOrden = (input: unknown): input is Orden => {
  if (typeof input !== "object" || input === null) return false;
  const orden = input as { t?: unknown; id?: unknown; version?: unknown; butaca?: unknown };
  if (orden.t === "listos" || orden.t === "otra" || orden.t === "menu") return true;
  if (orden.t === "juego") return typeof orden.id === "string" && orden.id.length <= 64;
  if (orden.t === "sigue") return typeof orden.version === "number";
  if (orden.t === "saca") return typeof orden.butaca === "string" && orden.butaca.length <= 64;
  return false;
};

/** Who is asking: the shared screen (the organizer's session), a phone with a seat, or a phone still at the door. */
export type Quien = { pantalla: boolean; userId: string | null; butacaId: string | null };

/**
 * What one screen gets every time it asks: the room as that screen may see it. `vista` is the
 * game's own view for this viewer, null outside a partida or for a phone without a seat.
 */
export type Foto = {
  /** The server's clock, so every phone counts the same seconds. */
  ahora: number;
  version: number;
  clave: string;
  fase: Fase;
  juego: { id: string; nombre: string } | null;
  juegos: { id: string; nombre: string; linea: string; minimo: number }[];
  butacas: (Butaca & { fuera: boolean })[];
  jugadores: string[];
  /** The seat with the advance button, or «pantalla». */
  manda: string;
  /** This viewer: «pantalla», a seat id, or null for a phone still at the door. */
  yo: string | null;
  /** Whether this viewer has the advance button. */
  mando: boolean;
  minimo: number;
  maximo: number;
  vista: unknown;
};

export const fotoDe = (sala: Sala, asientos: readonly Asiento[], juegos: readonly Juego[], quien: Quien, now: number): Foto => {
  const juego = juegos.find((cada) => cada.id === sala.juego);
  const esPantalla = quien.pantalla && quien.userId != null && quien.userId === sala.hostUserId;
  const butaca = esPantalla ? null : (asientos.find((asiento) => asiento.id === quien.butacaId && !asiento.fuera) ?? null);
  const mirada = esPantalla ? ({ tipo: "pantalla" } as const) : butaca ? ({ tipo: "butaca", id: butaca.id } as const) : null;
  return {
    ahora: now,
    version: sala.version,
    clave: sala.clave,
    fase: sala.fase,
    juego: juego ? { id: juego.id, nombre: juego.nombre } : null,
    juegos: juegos.map(({ id, nombre, linea, minimo }) => ({ id, nombre, linea, minimo })),
    butacas: asientos
      .slice()
      .sort((a, b) => a.seat - b.seat)
      .map(({ id, nombre, critter, seat, fuera }) => ({ id, nombre, critter, seat, fuera })),
    jugadores: sala.jugadores,
    manda: quienManda(sala, asientos),
    yo: esPantalla ? "pantalla" : (butaca?.id ?? null),
    mando: esPantalla || (butaca != null && puedeMandar(sala, asientos, { butacaId: butaca.id })),
    minimo: minimoDe(sala, juegos),
    maximo: SALA_MAXIMO,
    vista: mirada && enJuego(sala, juego) ? juego.modulo.view(sala.estado, mirada) : null,
  };
};
