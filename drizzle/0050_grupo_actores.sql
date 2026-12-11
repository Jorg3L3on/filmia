-- FIL-I72-3: cache of acted-movie counts per person for «¿Quién tiene más películas?» (Mayor o menor en grupo). Additive. Scaffolded with drizzle-kit generate, renumbered by hand.
CREATE TABLE "GrupoActor" (
	"tmdbId" integer PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"profilePath" text,
	"movieCount" integer NOT NULL,
	"fetchedAt" timestamp (3) DEFAULT now() NOT NULL
);
