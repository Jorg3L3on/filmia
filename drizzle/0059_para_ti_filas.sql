CREATE TABLE "ParaTiFilas" (
	"userId" text NOT NULL,
	"filtro" text NOT NULL,
	"day" text NOT NULL,
	"firma" text NOT NULL,
	"filas" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "ParaTiFilas_userId_filtro_pk" PRIMARY KEY("userId","filtro")
);
--> statement-breakpoint
CREATE TABLE "ParaTiSenal" (
	"userId" text NOT NULL,
	"key" text NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"gusto" integer DEFAULT 0 NOT NULL,
	"restUntil" timestamp (3),
	"pasos" integer DEFAULT 0 NOT NULL,
	"pasoDay" text,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "ParaTiSenal_userId_key_pk" PRIMARY KEY("userId","key")
);
--> statement-breakpoint
ALTER TABLE "ParaTiFilas" ADD CONSTRAINT "ParaTiFilas_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ParaTiSenal" ADD CONSTRAINT "ParaTiSenal_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;