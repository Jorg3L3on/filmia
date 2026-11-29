-- Para ti's deal (FIL-I64-5). ADDITIVE and idempotent: one new table, nothing altered or dropped,
-- so the build live today keeps working before and after it is applied. A cache written by the
-- nightly `gusto` cron: safe to empty. Scaffolded with `drizzle-kit generate`, renumbered and
-- guarded by hand.
CREATE TABLE IF NOT EXISTS "ParaTiDeal" (
	"userId" text NOT NULL,
	"antojo" text NOT NULL,
	"cards" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"portraitAt" timestamp (3),
	"fetchedAt" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "ParaTiDeal_userId_antojo_pk" PRIMARY KEY("userId","antojo")
);
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ParaTiDeal_userId_User_id_fk') THEN
    ALTER TABLE "ParaTiDeal" ADD CONSTRAINT "ParaTiDeal_userId_User_id_fk"
      FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
