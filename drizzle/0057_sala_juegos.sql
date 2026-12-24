CREATE TABLE "JuegoSalaButaca" (
	"id" text PRIMARY KEY NOT NULL,
	"salaId" text NOT NULL,
	"tokenHash" text NOT NULL,
	"nombre" text NOT NULL,
	"critter" integer NOT NULL,
	"seat" integer NOT NULL,
	"userId" text,
	"joinedAt" timestamp (3) DEFAULT now() NOT NULL,
	"leftAt" timestamp (3)
);
--> statement-breakpoint
CREATE TABLE "JuegoSala" (
	"id" text PRIMARY KEY NOT NULL,
	"clave" text NOT NULL,
	"hostUserId" text NOT NULL,
	"fase" text DEFAULT 'sala' NOT NULL,
	"juego" text,
	"estado" jsonb,
	"version" integer DEFAULT 0 NOT NULL,
	"jugadores" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"vistos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"partidas" integer DEFAULT 0 NOT NULL,
	"expiresAt" timestamp (3) NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "JuegoSalaButaca" ADD CONSTRAINT "JuegoSalaButaca_salaId_JuegoSala_id_fk" FOREIGN KEY ("salaId") REFERENCES "public"."JuegoSala"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "JuegoSalaButaca" ADD CONSTRAINT "JuegoSalaButaca_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "JuegoSala" ADD CONSTRAINT "JuegoSala_hostUserId_User_id_fk" FOREIGN KEY ("hostUserId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "JuegoSalaButaca_sala_seat_key" ON "JuegoSalaButaca" USING btree ("salaId","seat");--> statement-breakpoint
CREATE UNIQUE INDEX "JuegoSalaButaca_tokenHash_key" ON "JuegoSalaButaca" USING btree ("tokenHash");--> statement-breakpoint
CREATE UNIQUE INDEX "JuegoSala_clave_key" ON "JuegoSala" USING btree ("clave");--> statement-breakpoint
CREATE INDEX "JuegoSala_hostUserId_idx" ON "JuegoSala" USING btree ("hostUserId");--> statement-breakpoint
CREATE INDEX "JuegoSala_expiresAt_idx" ON "JuegoSala" USING btree ("expiresAt");