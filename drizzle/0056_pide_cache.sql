CREATE TABLE "PideCache" (
	"userId" text NOT NULL,
	"hash" text NOT NULL,
	"picks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "PideCache_userId_hash_pk" PRIMARY KEY("userId","hash")
);
--> statement-breakpoint
ALTER TABLE "PideCache" ADD CONSTRAINT "PideCache_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "PideCache_createdAt_idx" ON "PideCache" USING btree ("createdAt");