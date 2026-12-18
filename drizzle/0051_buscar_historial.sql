-- FIL-IDEA44 step 1: history of opened fichas and people for Buscar. Additive. Scaffolded with drizzle-kit generate, renumbered by hand.
CREATE TABLE "OpenedFicha" (
	"userId" text NOT NULL,
	"kind" "TitleKind" NOT NULL,
	"tmdbId" integer NOT NULL,
	"name" text NOT NULL,
	"posterPath" text,
	"year" integer,
	"openedAt" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "OpenedFicha_userId_kind_tmdbId_pk" PRIMARY KEY("userId","kind","tmdbId")
);
--> statement-breakpoint
CREATE TABLE "OpenedPerson" (
	"userId" text NOT NULL,
	"tmdbPersonId" integer NOT NULL,
	"name" text NOT NULL,
	"profilePath" text,
	"role" text NOT NULL,
	"roleLabel" text,
	"openedAt" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "OpenedPerson_userId_tmdbPersonId_pk" PRIMARY KEY("userId","tmdbPersonId")
);
--> statement-breakpoint
ALTER TABLE "OpenedFicha" ADD CONSTRAINT "OpenedFicha_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "OpenedPerson" ADD CONSTRAINT "OpenedPerson_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "OpenedFicha_userId_openedAt_idx" ON "OpenedFicha" USING btree ("userId","openedAt");--> statement-breakpoint
CREATE INDEX "OpenedPerson_userId_openedAt_idx" ON "OpenedPerson" USING btree ("userId","openedAt");