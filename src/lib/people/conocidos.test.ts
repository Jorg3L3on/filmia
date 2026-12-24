import assert from "node:assert/strict";
import { test } from "node:test";
import { conocidosDe, type ConocidosFilm } from "./conocidos";

const film = (catalogId: string, name: string, rating: number | null, people: unknown[]): ConocidosFilm => ({
  catalogId,
  tmdbId: Number(catalogId.replace(/\D/g, "")) || 1,
  name,
  rating,
  posterPath: null,
  people,
});
const person = (id: number, name: string, role: string) => ({ id, name, role, profilePath: null });
const here = [
  { id: 1, name: "Greta Gerwig", role: "director" as const },
  { id: 2, name: "Margot Robbie", role: "cast" as const },
  { id: 3, name: "Nadie", role: "cast" as const },
];

test("encuentra a quien ya estaba en otras películas tuyas, con lo que les diste", () => {
  const result = conocidosDe("b", here, [
    film("a1", "Lady Bird", 9, [person(1, "Greta Gerwig", "director")]),
    film("a2", "Mujercitas", 7, [person(1, "Greta Gerwig", "director"), person(2, "Margot Robbie", "cast")]),
  ]);
  assert.deepEqual(result.map((p) => p.name), ["Greta Gerwig", "Margot Robbie"]);
  assert.deepEqual(result[0].films.map((f) => [f.name, f.rating]), [["Lady Bird", 9], ["Mujercitas", 7]]);
});

test("la propia película no cuenta y sin coincidencias no hay nadie", () => {
  assert.deepEqual(conocidosDe("b", here, [film("b", "Barbie", 8, [person(1, "Greta Gerwig", "director")])]), []);
  assert.deepEqual(conocidosDe("b", here, []), []);
});

test("quien repite rol aparece una vez con su rol más alto", () => {
  const result = conocidosDe(
    "b",
    [{ id: 1, name: "Greta", role: "cast" }, { id: 1, name: "Greta", role: "director" }],
    [film("a1", "X", null, [person(1, "Greta", "cast")])],
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].role, "director");
});
