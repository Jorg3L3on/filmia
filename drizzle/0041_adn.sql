-- ADN (FIL-I65-2): Claude's trait reading of each catalog title. ADDITIVE and idempotent: one new
-- table, nothing altered or dropped, so the build live today keeps working before and after it is
-- applied. Written by the nightly para-ti cron; safe to empty (titles are read again).
-- Scaffolded with `drizzle-kit generate`, renumbered and guarded by hand.
CREATE TABLE IF NOT EXISTS "CatalogDna" (
	"catalogId" text PRIMARY KEY NOT NULL,
	"traits" smallint[] NOT NULL,
	"age" smallint NOT NULL,
	"confidence" smallint NOT NULL,
	"model" text NOT NULL,
	"schemaVersion" integer NOT NULL,
	"inputHash" text NOT NULL,
	"readAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CatalogDna_catalogId_Catalog_id_fk') THEN
    ALTER TABLE "CatalogDna" ADD CONSTRAINT "CatalogDna_catalogId_Catalog_id_fk"
      FOREIGN KEY ("catalogId") REFERENCES "public"."Catalog"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
