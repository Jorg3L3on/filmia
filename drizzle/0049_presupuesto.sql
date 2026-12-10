-- FIL-I72-2: production budget (USD) from TMDB `budget`, for the «Presupuesto» category of Mayor o menor en grupo. Nullable: TMDB sends 0 when it does not know.
ALTER TABLE "Catalog" ADD COLUMN IF NOT EXISTS "budgetUsd" bigint;
