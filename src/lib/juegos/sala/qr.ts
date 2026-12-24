/**
 * A QR code for the room's link (FIL-107), pure and small: bytes only, error correction M,
 * versions 1 to 6 (up to 106 bytes, far more than `https://…/sala/PUMA` needs). Written here
 * because the app has no QR library and one link does not justify a dependency.
 *
 * `qr(text)` returns the modules as rows of booleans (true is dark), without the quiet zone, or
 * null when the text does not fit.
 */

/** Per version, at level M: error-correction codewords per block, and how many blocks of how many data codewords. */
const VERSIONES = [
  { ec: 10, bloques: [16] },
  { ec: 16, bloques: [28] },
  { ec: 26, bloques: [44] },
  { ec: 18, bloques: [32, 32] },
  { ec: 24, bloques: [43, 43] },
  { ec: 16, bloques: [27, 27, 27, 27] },
] as const;

const ALINEA = [null, 18, 22, 26, 30, 34] as const;

// GF(256) with the QR polynomial x^8 + x^4 + x^3 + x^2 + 1.
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255]!;
}

const por = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a]! + LOG[b]!]!);

/** The Reed–Solomon error-correction codewords of one block. */
export const correccion = (datos: readonly number[], cuantos: number): number[] => {
  // The generator polynomial (x - 2^0)(x - 2^1)…, highest term first and left out.
  let generador = [1];
  for (let i = 0; i < cuantos; i += 1) {
    const siguiente = new Array<number>(generador.length + 1).fill(0);
    for (let j = 0; j < generador.length; j += 1) {
      siguiente[j] = siguiente[j]! ^ generador[j]!;
      siguiente[j + 1] = siguiente[j + 1]! ^ por(generador[j]!, EXP[i]!);
    }
    generador = siguiente;
  }
  const resto = new Array<number>(cuantos).fill(0);
  for (const dato of datos) {
    const factor = dato ^ resto.shift()!;
    resto.push(0);
    for (let j = 0; j < cuantos; j += 1) resto[j] = resto[j]! ^ por(generador[j + 1]!, factor);
  }
  return resto;
};

/** The 15 format bits for level M and a mask: 5 data bits, 10 of BCH, and the fixed XOR. */
export const formato = (mascara: number) => {
  const datos = mascara; // level M is 00
  let resto = datos;
  for (let i = 0; i < 10; i += 1) resto = (resto << 1) ^ ((resto >>> 9) * 0x537);
  return ((datos << 10) | resto) ^ 0x5412;
};

const MASCARAS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** The text as codewords of one version: mode, length, bytes, padding, then the blocks interleaved with their correction. */
const palabras = (bytes: Uint8Array, version: number) => {
  const { ec, bloques } = VERSIONES[version - 1]!;
  const total = bloques.reduce((suma, cada) => suma + cada, 0);
  const bits: number[] = [];
  const pon = (valor: number, largo: number) => {
    for (let i = largo - 1; i >= 0; i -= 1) bits.push((valor >>> i) & 1);
  };
  pon(0b0100, 4);
  pon(bytes.length, 8);
  for (const byte of bytes) pon(byte, 8);
  pon(0, Math.min(4, total * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const datos: number[] = [];
  for (let i = 0; i < bits.length; i += 8) datos.push(bits.slice(i, i + 8).reduce((valor, bit) => (valor << 1) | bit, 0));
  for (let relleno = 0xec; datos.length < total; relleno ^= 0xec ^ 0x11) datos.push(relleno);

  const partes: number[][] = [];
  let desde = 0;
  for (const largo of bloques) {
    partes.push(datos.slice(desde, desde + largo));
    desde += largo;
  }
  const correcciones = partes.map((parte) => correccion(parte, ec));
  const salida: number[] = [];
  for (let i = 0; i < Math.max(...bloques); i += 1) for (const parte of partes) if (i < parte.length) salida.push(parte[i]!);
  for (let i = 0; i < ec; i += 1) for (const cada of correcciones) salida.push(cada[i]!);
  return salida;
};

/** The fixed parts of a version: which modules are dark and which are reserved (not data). */
const plantilla = (version: number) => {
  const lado = version * 4 + 17;
  const oscuro = Array.from({ length: lado }, () => new Array<boolean>(lado).fill(false));
  const fijo = Array.from({ length: lado }, () => new Array<boolean>(lado).fill(false));
  const pon = (x: number, y: number, valor: boolean) => {
    if (x < 0 || y < 0 || x >= lado || y >= lado) return;
    oscuro[y]![x] = valor;
    fijo[y]![x] = true;
  };
  // Timing lines.
  for (let i = 0; i < lado; i += 1) {
    pon(6, i, i % 2 === 0);
    pon(i, 6, i % 2 === 0);
  }
  // The three finders, each with its light border.
  for (const [cx, cy] of [[3, 3], [lado - 4, 3], [3, lado - 4]] as const) {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const lejos = Math.max(Math.abs(dx), Math.abs(dy));
        pon(cx + dx, cy + dy, lejos !== 2 && lejos !== 4);
      }
    }
  }
  // One alignment pattern from version 2 on, near the corner without a finder.
  const centro = ALINEA[version - 1];
  if (centro != null) {
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) pon(centro + dx, centro + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  // Where the format bits go (written once the mask is chosen), and the module that is always dark.
  for (let i = 0; i < 9; i += 1) {
    if (!fijo[8]![i]) pon(i, 8, false);
    if (!fijo[i]![8]) pon(8, i, false);
  }
  for (let i = 0; i < 8; i += 1) {
    pon(lado - 1 - i, 8, false);
    pon(8, lado - 1 - i, false);
  }
  pon(8, lado - 8, true);
  return { lado, oscuro, fijo };
};

const ponFormato = (oscuro: boolean[][], lado: number, mascara: number) => {
  const bits = formato(mascara);
  const bit = (i: number) => ((bits >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i += 1) oscuro[i]![8] = bit(i);
  oscuro[7]![8] = bit(6);
  oscuro[8]![8] = bit(7);
  oscuro[8]![7] = bit(8);
  for (let i = 9; i < 15; i += 1) oscuro[8]![14 - i] = bit(i);
  for (let i = 0; i < 8; i += 1) oscuro[8]![lado - 1 - i] = bit(i);
  for (let i = 8; i < 15; i += 1) oscuro[lado - 15 + i]![8] = bit(i);
  oscuro[lado - 8]![8] = true;
};

/** How hard a symbol is to read, by the standard's four rules: the mask with the lowest score wins. */
const castigo = (oscuro: readonly boolean[][], lado: number) => {
  let puntos = 0;
  const lineas: boolean[][] = [];
  for (let i = 0; i < lado; i += 1) {
    lineas.push(oscuro[i]!.slice());
    lineas.push(oscuro.map((fila) => fila[i]!));
  }
  for (const linea of lineas) {
    // Rule 1: five or more of the same color in a row.
    let racha = 1;
    for (let i = 1; i <= lado; i += 1) {
      if (i < lado && linea[i] === linea[i - 1]) racha += 1;
      else {
        if (racha >= 5) puntos += racha - 2;
        racha = 1;
      }
    }
    // Rule 3: something that looks like a finder (1 1 3 1 1 with four light modules at one side).
    const texto = linea.map((cada) => (cada ? "1" : "0")).join("");
    for (const patron of ["10111010000", "00001011101"]) {
      for (let desde = texto.indexOf(patron); desde !== -1; desde = texto.indexOf(patron, desde + 1)) puntos += 40;
    }
  }
  // Rule 2: 2 × 2 blocks of one color.
  for (let y = 0; y < lado - 1; y += 1) {
    for (let x = 0; x < lado - 1; x += 1) {
      const color = oscuro[y]![x];
      if (color === oscuro[y]![x + 1] && color === oscuro[y + 1]![x] && color === oscuro[y + 1]![x + 1]) puntos += 3;
    }
  }
  // Rule 4: how far the share of dark modules is from half.
  const oscuros = oscuro.reduce((suma, fila) => suma + fila.filter(Boolean).length, 0);
  puntos += Math.floor(Math.abs((oscuros * 100) / (lado * lado) - 50) / 5) * 10;
  return puntos;
};

/** The order in which data modules are filled: two columns at a time, from the bottom right, going up and down. */
export const recorrido = (lado: number, fijo: readonly boolean[][]) => {
  const orden: [x: number, y: number][] = [];
  for (let derecha = lado - 1; derecha >= 1; derecha -= 2) {
    if (derecha === 6) derecha = 5;
    for (let paso = 0; paso < lado; paso += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = derecha - j;
        const sube = ((derecha + 1) & 2) === 0;
        const y = sube ? lado - 1 - paso : paso;
        if (!fijo[y]![x]) orden.push([x, y]);
      }
    }
  }
  return orden;
};

export const QR_MAXIMO = 106;

export const qr = (texto: string): boolean[][] | null => {
  const bytes = new TextEncoder().encode(texto);
  const version = VERSIONES.findIndex(({ bloques }) => bytes.length <= bloques.reduce((suma, cada) => suma + cada, 0) - 2) + 1;
  if (version === 0) return null;
  const { lado, oscuro, fijo } = plantilla(version);
  const datos = palabras(bytes, version);
  const orden = recorrido(lado, fijo);
  orden.forEach(([x, y], i) => {
    const palabra = datos[i >>> 3];
    oscuro[y]![x] = palabra != null && ((palabra >>> (7 - (i & 7))) & 1) === 1;
  });

  let mejor: { puntos: number; modulos: boolean[][] } | null = null;
  for (let mascara = 0; mascara < MASCARAS.length; mascara += 1) {
    const modulos = oscuro.map((fila) => fila.slice());
    for (const [x, y] of orden) if (MASCARAS[mascara]!(x, y)) modulos[y]![x] = !modulos[y]![x];
    ponFormato(modulos, lado, mascara);
    const puntos = castigo(modulos, lado);
    if (!mejor || puntos < mejor.puntos) mejor = { puntos, modulos };
  }
  return mejor!.modulos;
};

/** Internals the tests read a symbol back with. */
export const QR_INTERNO = { VERSIONES, MASCARAS, plantilla };
