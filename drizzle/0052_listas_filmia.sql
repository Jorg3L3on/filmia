-- FIL-IDEA45 · Listas de Filmia: listas que publica Filmia para todos, sus títulos y quién las sigue. Additive. Scaffolded with drizzle-kit generate, renumbered by hand.
CREATE TYPE "public"."FilmiaListSource" AS ENUM('DIJO', 'SELECCION');--> statement-breakpoint
CREATE TABLE "FilmiaListFollow" (
	"listId" text NOT NULL,
	"userId" text NOT NULL,
	"followedAt" timestamp (3) DEFAULT now() NOT NULL,
	"seenAt" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "FilmiaListFollow_listId_userId_pk" PRIMARY KEY("listId","userId")
);
--> statement-breakpoint
CREATE TABLE "FilmiaListItem" (
	"listId" text NOT NULL,
	"catalogId" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"note" text,
	"pending" boolean DEFAULT false NOT NULL,
	"addedAt" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "FilmiaListItem_listId_catalogId_pk" PRIMARY KEY("listId","catalogId")
);
--> statement-breakpoint
CREATE TABLE "FilmiaList" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"source" "FilmiaListSource" NOT NULL,
	"saidBy" text,
	"sourceName" text,
	"sourceUrl" text,
	"year" integer,
	"publishedAt" timestamp (3),
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "FilmiaListFollow" ADD CONSTRAINT "FilmiaListFollow_listId_FilmiaList_id_fk" FOREIGN KEY ("listId") REFERENCES "public"."FilmiaList"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FilmiaListFollow" ADD CONSTRAINT "FilmiaListFollow_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FilmiaListItem" ADD CONSTRAINT "FilmiaListItem_listId_FilmiaList_id_fk" FOREIGN KEY ("listId") REFERENCES "public"."FilmiaList"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FilmiaListItem" ADD CONSTRAINT "FilmiaListItem_catalogId_Catalog_id_fk" FOREIGN KEY ("catalogId") REFERENCES "public"."Catalog"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "FilmiaListFollow_userId_idx" ON "FilmiaListFollow" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "FilmiaListItem_listId_position_idx" ON "FilmiaListItem" USING btree ("listId","position");--> statement-breakpoint
CREATE INDEX "FilmiaListItem_catalogId_idx" ON "FilmiaListItem" USING btree ("catalogId");--> statement-breakpoint
CREATE UNIQUE INDEX "FilmiaList_slug_key" ON "FilmiaList" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "FilmiaList_publishedAt_idx" ON "FilmiaList" USING btree ("publishedAt");