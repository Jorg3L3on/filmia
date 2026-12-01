CREATE TABLE "ParaTiHoy" (
	"userId" text PRIMARY KEY NOT NULL,
	"day" text NOT NULL,
	"titles" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ParaTiHoy" ADD CONSTRAINT "ParaTiHoy_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;