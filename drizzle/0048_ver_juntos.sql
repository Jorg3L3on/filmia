CREATE TABLE "VerJuntosCard" (
	"id" text PRIMARY KEY NOT NULL,
	"roomId" text NOT NULL,
	"catalogId" text NOT NULL,
	"round" integer DEFAULT 1 NOT NULL,
	"position" integer NOT NULL,
	"source" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "VerJuntosRoom" (
	"id" text PRIMARY KEY NOT NULL,
	"hostUserId" text,
	"guestUserId" text,
	"guestKey" text,
	"tokenHash" text NOT NULL,
	"round" integer DEFAULT 1 NOT NULL,
	"joinedAt" timestamp (3),
	"expiresAt" timestamp (3) NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "VerJuntosVote" (
	"cardId" text NOT NULL,
	"voter" text NOT NULL,
	"yes" boolean NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "VerJuntosVote_cardId_voter_pk" PRIMARY KEY("cardId","voter")
);
--> statement-breakpoint
ALTER TABLE "VerJuntosCard" ADD CONSTRAINT "VerJuntosCard_roomId_VerJuntosRoom_id_fk" FOREIGN KEY ("roomId") REFERENCES "public"."VerJuntosRoom"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "VerJuntosRoom" ADD CONSTRAINT "VerJuntosRoom_hostUserId_User_id_fk" FOREIGN KEY ("hostUserId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "VerJuntosRoom" ADD CONSTRAINT "VerJuntosRoom_guestUserId_User_id_fk" FOREIGN KEY ("guestUserId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "VerJuntosVote" ADD CONSTRAINT "VerJuntosVote_cardId_VerJuntosCard_id_fk" FOREIGN KEY ("cardId") REFERENCES "public"."VerJuntosCard"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "VerJuntosCard_room_round_position_key" ON "VerJuntosCard" USING btree ("roomId","round","position");--> statement-breakpoint
CREATE INDEX "VerJuntosCard_roomId_idx" ON "VerJuntosCard" USING btree ("roomId");--> statement-breakpoint
CREATE UNIQUE INDEX "VerJuntosRoom_tokenHash_key" ON "VerJuntosRoom" USING btree ("tokenHash");--> statement-breakpoint
CREATE INDEX "VerJuntosRoom_hostUserId_idx" ON "VerJuntosRoom" USING btree ("hostUserId");--> statement-breakpoint
CREATE INDEX "VerJuntosRoom_expiresAt_idx" ON "VerJuntosRoom" USING btree ("expiresAt");