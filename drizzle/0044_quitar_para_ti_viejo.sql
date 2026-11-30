-- FIL-64: drop the old Para ti's tables. DESTRUCTIVE: nothing writes or reads them since FIL-I65-6
-- (in production since 3c68895); all four were caches or the retired AI tone reader. No other table
-- points at them, so no CASCADE. IF EXISTS keeps it safe to run twice. Scaffolded with
-- `drizzle-kit generate`, renumbered by hand.
DROP TABLE IF EXISTS "CatalogTone";--> statement-breakpoint
DROP TABLE IF EXISTS "ParaTiCandidate";--> statement-breakpoint
DROP TABLE IF EXISTS "ParaTiDeal";--> statement-breakpoint
DROP TABLE IF EXISTS "ParaTiPool";
