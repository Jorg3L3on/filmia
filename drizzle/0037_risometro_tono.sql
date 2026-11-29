-- Risómetro (FIL-I62-1). ADDITIVE and idempotent: two new tables, nothing altered or dropped,
-- so the build live today keeps working before and after it is applied.
-- CatalogTone holds what the AI reader wrote per title; titles without a row are scored by the
-- free rules scorer at read time. AppSetting holds the admin's AI-reader switch.
-- Scaffolded with `drizzle-kit generate`, renumbered and guarded by hand.
CREATE TABLE IF NOT EXISTS "AppSetting" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "CatalogTone" (
	"catalogId" text PRIMARY KEY NOT NULL,
	"laugh" smallint NOT NULL,
	"cry" smallint NOT NULL,
	"fear" smallint NOT NULL,
	"adrenaline" smallint NOT NULL,
	"think" smallint NOT NULL,
	"laughKind" text,
	"source" text NOT NULL,
	"model" text,
	"inputHash" text NOT NULL,
	"scoredAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CatalogTone_catalogId_Catalog_id_fk') THEN
    ALTER TABLE "CatalogTone" ADD CONSTRAINT "CatalogTone_catalogId_Catalog_id_fk"
      FOREIGN KEY ("catalogId") REFERENCES "public"."Catalog"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
