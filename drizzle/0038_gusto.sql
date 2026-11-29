-- «Tu gusto» (FIL-I64-2). ADDITIVE and idempotent: one new table, nothing altered or dropped,
-- so the build live today keeps working before and after it is applied.
-- One row per person, created on the first write: the «Nunca me muestres» list, every
-- «No es cierto», and (FIL-I64-3) the portrait. Scaffolded with `drizzle-kit generate`,
-- renumbered and guarded by hand.
CREATE TABLE IF NOT EXISTS "UserTaste" (
	"userId" text PRIMARY KEY NOT NULL,
	"neverList" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"corrections" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"portrait" jsonb,
	"portraitSource" text,
	"portraitAt" timestamp (3),
	"signalsAtPortrait" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'UserTaste_userId_User_id_fk') THEN
    ALTER TABLE "UserTaste" ADD CONSTRAINT "UserTaste_userId_User_id_fk"
      FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
