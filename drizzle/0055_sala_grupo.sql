CREATE TABLE "VerJuntosMember" (
	"id" text PRIMARY KEY NOT NULL,
	"roomId" text NOT NULL,
	"voter" text NOT NULL,
	"userId" text,
	"guestKey" text,
	"name" text NOT NULL,
	"finishedRound" integer,
	"joinedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "VerJuntosRoom" ADD COLUMN "capacity" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "VerJuntosMember" ADD CONSTRAINT "VerJuntosMember_roomId_VerJuntosRoom_id_fk" FOREIGN KEY ("roomId") REFERENCES "public"."VerJuntosRoom"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "VerJuntosMember" ADD CONSTRAINT "VerJuntosMember_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "VerJuntosMember_room_voter_key" ON "VerJuntosMember" USING btree ("roomId","voter");--> statement-breakpoint
CREATE INDEX "VerJuntosMember_roomId_idx" ON "VerJuntosMember" USING btree ("roomId");--> statement-breakpoint
CREATE INDEX "VerJuntosMember_userId_idx" ON "VerJuntosMember" USING btree ("userId");
--> statement-breakpoint
INSERT INTO "VerJuntosMember" ("id", "roomId", "voter", "userId", "name")
SELECT 'm-' || "id" || '-host', "id", 'host', "hostUserId", 'Anfitrión' FROM "VerJuntosRoom";--> statement-breakpoint
INSERT INTO "VerJuntosMember" ("id", "roomId", "voter", "userId", "guestKey", "name", "joinedAt")
SELECT 'm-' || "id" || '-guest', "id", 'guest', "guestUserId", "guestKey", 'Invitado', "joinedAt" FROM "VerJuntosRoom" WHERE "joinedAt" IS NOT NULL;
