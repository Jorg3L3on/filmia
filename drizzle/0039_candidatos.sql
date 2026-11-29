-- Para ti per-person candidates (FIL-I64-4). ADDITIVE and idempotent: one new table, nothing
-- altered or dropped, so the build live today keeps working before and after it is applied.
-- A cache filled by the nightly `gusto` cron: safe to empty. Scaffolded with `drizzle-kit
-- generate`, renumbered and guarded by hand.
CREATE TABLE IF NOT EXISTS "ParaTiCandidate" (
	"userId" text NOT NULL,
	"catalogId" text NOT NULL,
	"antojo" text NOT NULL,
	"source" text NOT NULL,
	"vein" text,
	"seed" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"fetchedAt" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "ParaTiCandidate_userId_catalogId_antojo_pk" PRIMARY KEY("userId","catalogId","antojo")
);
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ParaTiCandidate_userId_User_id_fk') THEN
    ALTER TABLE "ParaTiCandidate" ADD CONSTRAINT "ParaTiCandidate_userId_User_id_fk"
      FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ParaTiCandidate_catalogId_Catalog_id_fk') THEN
    ALTER TABLE "ParaTiCandidate" ADD CONSTRAINT "ParaTiCandidate_catalogId_Catalog_id_fk"
      FOREIGN KEY ("catalogId") REFERENCES "public"."Catalog"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ParaTiCandidate_userId_antojo_idx" ON "ParaTiCandidate" USING btree ("userId","antojo");
