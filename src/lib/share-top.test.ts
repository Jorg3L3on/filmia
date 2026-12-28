import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filasDelTop, topAlt, topFileName, topOwnerName, topRotulo, topTitulo } from "@/lib/share-top";
import { signShareToken, verifyShareToken } from "@/lib/share-token";

describe("«Compartir tu top» (FIL-154): lo que dice y cómo se acomoda", () => {
  it("solo enseña el primer nombre, y nunca un correo", () => {
    assert.equal(topOwnerName("Mariana López Ruiz"), "Mariana");
    assert.equal(topOwnerName("  Ana  "), "Ana");
    assert.equal(topOwnerName("ana@filmia.test"), null);
    assert.equal(topOwnerName(""), null);
    assert.equal(topOwnerName(null), null);
    assert.ok(topOwnerName("Maximiliano-Alejandro-Sebastián")!.length <= 18);
  });

  it("el rótulo dice cuántas son de verdad", () => {
    assert.equal(topRotulo("Mariana", 10), "El top 10 de Mariana");
    assert.equal(topRotulo("Mariana", 4), "El top 4 de Mariana");
    assert.equal(topRotulo("Mariana", 1), "El número 1 de Mariana");
    assert.equal(topRotulo(null, 10), "Mi top 10");
    assert.equal(topRotulo(null, 1), "Mi número 1");
  });

  it("de una a diez películas, todas caben: una fila hasta cinco y dos después", () => {
    assert.deepEqual(
      Array.from({ length: 10 }, (_, index) => filasDelTop(index + 1)),
      [[], [1], [2], [3], [4], [5], [2, 4], [3, 4], [4, 4], [4, 5]],
    );
    assert.deepEqual(filasDelTop(37), [4, 5]);
  });

  it("nombra el año en el título, en el archivo y para el lector de pantalla", () => {
    assert.equal(topTitulo(2026), "Lo mejor de 2026");
    assert.equal(topFileName(2026), "filmia-top-2026.jpg");
    assert.equal(topAlt(2026, ["Duna", "Roma"]), "Lo mejor de 2026: 1, Duna; 2, Roma.");
  });

  it("su enlace no abre una lista ni al revés", () => {
    const secret = "secreto-de-prueba";
    const id = "clx9w2k3h0000qz8r4v6y7t1a";
    const token = signShareToken("top", id, secret);
    assert.equal(verifyShareToken("top", token, secret), id);
    assert.equal(verifyShareToken("lista", token, secret), null);
    assert.equal(verifyShareToken("top", signShareToken("lista", id, secret), secret), null);
    assert.equal(verifyShareToken("top", `${id}.${"a".repeat(22)}`, secret), null);
  });
});
