-- FIL-I70-1: worldwide box office (USD) from TMDB `revenue`, for the «Taquilla» category of Mayor o menor en grupo. Nullable: TMDB sends 0 when it does not know. Scaffolded with `drizzle-kit generate`, renumbered by hand.
ALTER TABLE "Catalog" ADD COLUMN IF NOT EXISTS "revenueUsd" bigint;
