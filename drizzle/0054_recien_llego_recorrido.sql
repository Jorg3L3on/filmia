CREATE TABLE "PlatformCatalogDay" (
	"day" date NOT NULL,
	"providerId" integer NOT NULL,
	"kind" "TitleKind" NOT NULL,
	"tmdbId" integer NOT NULL,
	"catalogId" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "PlatformCatalogDay_day_providerId_kind_tmdbId_pk" PRIMARY KEY("day","providerId","kind","tmdbId")
);
--> statement-breakpoint
CREATE TABLE "PlatformCrawlRun" (
	"day" date PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"cursor" jsonb,
	"pagesFetched" integer DEFAULT 0 NOT NULL,
	"titlesSeen" integer DEFAULT 0 NOT NULL,
	"arrivals" integer DEFAULT 0 NOT NULL,
	"catalogAdded" integer DEFAULT 0 NOT NULL,
	"error" text,
	"startedAt" timestamp (3) DEFAULT now() NOT NULL,
	"finishedAt" timestamp (3)
);
--> statement-breakpoint
ALTER TABLE "Catalog" ADD COLUMN "arrivalOrigin" text;--> statement-breakpoint
ALTER TABLE "PlatformCatalogDay" ADD CONSTRAINT "PlatformCatalogDay_catalogId_Catalog_id_fk" FOREIGN KEY ("catalogId") REFERENCES "public"."Catalog"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "PlatformCatalogDay_providerId_day_idx" ON "PlatformCatalogDay" USING btree ("providerId","day");