-- La lectura (FIL-I65-3): each person's taste as stored, per situation. ADDITIVE and idempotent:
-- one new table, nothing altered or dropped. Derived data recomputed when the library or the
-- catalog readings change: safe to empty. Scaffolded with `drizzle-kit generate`, renumbered and
-- guarded by hand.
CREATE TABLE IF NOT EXISTS "UserLectura" (
	"userId" text NOT NULL,
	"situation" text DEFAULT 'solo' NOT NULL,
	"libraryVersion" text NOT NULL,
	"catalogVersion" text NOT NULL,
	"evidence" integer NOT NULL,
	"cold" boolean NOT NULL,
	"weights" real[],
	"bias" real,
	"top" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"computedAt" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "UserLectura_userId_situation_pk" PRIMARY KEY("userId","situation")
);
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'UserLectura_userId_User_id_fk') THEN
    ALTER TABLE "UserLectura" ADD CONSTRAINT "UserLectura_userId_User_id_fk"
      FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
