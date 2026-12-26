CREATE TABLE "ParaTiPedido" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"titles" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "User" ADD COLUMN "paraTiPrefs" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "ParaTiPedido" ADD CONSTRAINT "ParaTiPedido_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ParaTiPedido_userId_updatedAt_idx" ON "ParaTiPedido" USING btree ("userId","updatedAt");