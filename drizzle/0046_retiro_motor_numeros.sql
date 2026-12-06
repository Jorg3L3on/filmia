-- FIL-I66-5: drop the numbers engine's tables. DESTRUCTIVE: nothing writes or reads them once this
-- release is in production. CatalogDna held Claude's trait readings (FIL-I65-2), UserLectura each
-- person's computed taste (FIL-I65-3), SessionEvent the old session's clicks (FIL-I65-5). No other
-- table points at them, so no CASCADE. IF EXISTS keeps it safe to run twice. Scaffolded with
-- `drizzle-kit generate`, renumbered by hand.
DROP TABLE IF EXISTS "CatalogDna";--> statement-breakpoint
DROP TABLE IF EXISTS "SessionEvent";--> statement-breakpoint
DROP TABLE IF EXISTS "UserLectura";
