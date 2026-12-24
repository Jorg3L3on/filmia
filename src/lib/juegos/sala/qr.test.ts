import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { QR_INTERNO, QR_MAXIMO, correccion, formato, qr, recorrido } from "@/lib/juegos/sala/qr";

/** Reads a symbol back the way a scanner does (without fixing errors): format, mask, codewords, blocks, text. */
const lee = (modulos: boolean[][]) => {
  const lado = modulos.length;
  const version = (lado - 17) / 4;
  let bits = 0;
  for (let i = 0; i <= 5; i += 1) bits |= Number(modulos[i]![8]) << i;
  bits |= Number(modulos[7]![8]) << 6;
  bits |= Number(modulos[8]![8]) << 7;
  bits |= Number(modulos[8]![7]) << 8;
  for (let i = 9; i < 15; i += 1) bits |= Number(modulos[8]![14 - i]) << i;
  let copia = 0;
  for (let i = 0; i < 8; i += 1) copia |= Number(modulos[8]![lado - 1 - i]) << i;
  for (let i = 8; i < 15; i += 1) copia |= Number(modulos[lado - 15 + i]![8]) << i;
  const mascara = [0, 1, 2, 3, 4, 5, 6, 7].find((cada) => formato(cada) === bits);
  assert.equal(copia, bits, "both copies of the format bits agree");
  assert.notEqual(mascara, undefined, "the format bits are a valid level-M word");

  const { fijo } = QR_INTERNO.plantilla(version);
  const orden = recorrido(lado, fijo);
  const { ec, bloques } = QR_INTERNO.VERSIONES[version - 1]!;
  const total = bloques.reduce((suma, cada) => suma + cada, 0) + ec * bloques.length;
  const palabras = Array.from({ length: total }, (_, n) => {
    let valor = 0;
    for (let i = 0; i < 8; i += 1) {
      const [x, y] = orden[n * 8 + i]!;
      valor = (valor << 1) | Number(modulos[y]![x] !== QR_INTERNO.MASCARAS[mascara!]!(x, y));
    }
    return valor;
  });
  const partes = bloques.map(() => [] as number[]);
  let n = 0;
  for (let i = 0; i < Math.max(...bloques); i += 1) for (const parte of partes) parte.push(palabras[n++]!);
  const correcciones = bloques.map(() => [] as number[]);
  for (let i = 0; i < ec; i += 1) for (const cada of correcciones) cada.push(palabras[n++]!);
  partes.forEach((parte, i) => assert.deepEqual(correccion(parte, ec), correcciones[i], `block ${i} carries its own correction`));

  const datos = partes.flat();
  assert.equal(datos[0]! >>> 4, 0b0100, "byte mode");
  const largo = ((datos[0]! & 0xf) << 4) | (datos[1]! >>> 4);
  const bytes = Array.from({ length: largo }, (_, i) => ((datos[i + 1]! & 0xf) << 4) | (datos[i + 2]! >>> 4));
  return { version, mascara, texto: new TextDecoder().decode(new Uint8Array(bytes)) };
};

describe("the room's QR code (FIL-107)", () => {
  it("computes the standard's own Reed–Solomon example", () => {
    // ISO/IEC 18004, «01234567» at 1-M.
    const datos = [0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11];
    assert.deepEqual(correccion(datos, 10), [0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55]);
  });

  it("writes the standard's format words for level M", () => {
    assert.equal(formato(0), 0b101010000010010);
    assert.equal(formato(5), 0b100000011001110);
  });

  it("reads back as the same link, at every size it can make", () => {
    for (const texto of ["HOLA", "https://filmia.app/sala/PUMA", "https://filmia-git-sandbox.vercel.app/sala/LOBO", "http://192.168.1.97:3000/sala/TACO?x=" + "a".repeat(40), "ñandú: ¿así le pusieron? " + "x".repeat(60)]) {
      const modulos = qr(texto);
      assert.ok(modulos, texto);
      assert.ok(modulos.every((fila) => fila.length === modulos.length), "square");
      assert.equal(lee(modulos).texto, texto);
    }
    assert.deepEqual([qr("a".repeat(14))!.length, qr("a".repeat(15))!.length, qr("a".repeat(QR_MAXIMO))!.length], [21, 25, 41]);
  });

  it("draws the three finders, the timing lines and the dark module", () => {
    const modulos = qr("https://filmia.app/sala/PUMA")!;
    const lado = modulos.length;
    const buscador = ["1111111", "1000001", "1011101", "1011101", "1011101", "1000001", "1111111"];
    for (const [x0, y0] of [[0, 0], [lado - 7, 0], [0, lado - 7]] as const) {
      assert.deepEqual(buscador.map((_, y) => modulos[y0 + y]!.slice(x0, x0 + 7).map(Number).join("")), buscador);
    }
    for (let i = 8; i < lado - 8; i += 1) {
      assert.equal(modulos[6]![i], i % 2 === 0);
      assert.equal(modulos[i]![6], i % 2 === 0);
    }
    assert.equal(modulos[lado - 8]![8], true);
  });

  it("says no to a text that does not fit", () => {
    assert.equal(qr("a".repeat(QR_MAXIMO + 1)), null);
  });
});
