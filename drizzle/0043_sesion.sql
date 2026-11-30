-- Para ti session events (FIL-I65-5). ADDITIVE and idempotent: one new table and its index, nothing
-- altered or dropped. No free-text column: a typed request is recorded as having happened, never
-- its words. Scaffolded with `drizzle-kit generate`, renumbered and guarded by hand.
CREATE TABLE IF NOT EXISTS "SessionEvent" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"sessionId" text NOT NULL,
	"kind" text NOT NULL,
	"dial" text,
	"side" text,
	"catalogId" text,
	"position" integer,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SessionEvent_userId_User_id_fk') THEN
    ALTER TABLE "SessionEvent" ADD CONSTRAINT "SessionEvent_userId_User_id_fk"
      FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SessionEvent_catalogId_Catalog_id_fk') THEN
    ALTER TABLE "SessionEvent" ADD CONSTRAINT "SessionEvent_catalogId_Catalog_id_fk"
      FOREIGN KEY ("catalogId") REFERENCES "public"."Catalog"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "SessionEvent_userId_createdAt_idx" ON "SessionEvent" USING btree ("userId","createdAt");
