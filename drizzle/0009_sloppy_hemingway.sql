CREATE TABLE IF NOT EXISTS "document_resources_private" (
	"id" serial PRIMARY KEY NOT NULL,
	"document_id" integer NOT NULL,
	"resource_id" integer NOT NULL,
	"position_in_delta" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "document_resources_private_document_id_resource_id_unique" UNIQUE("document_id","resource_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "document_resources_public" (
	"id" serial PRIMARY KEY NOT NULL,
	"document_id" integer NOT NULL,
	"resource_id" integer NOT NULL,
	"position_in_delta" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "document_resources_public_document_id_resource_id_unique" UNIQUE("document_id","resource_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "documents_private" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(200),
	"content" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "document_resources" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "document_resources" CASCADE;--> statement-breakpoint
ALTER TABLE "documents" RENAME TO "documents_public";--> statement-breakpoint
ALTER TABLE "document_permissions" DROP CONSTRAINT "document_permissions_document_id_documents_id_fk";
--> statement-breakpoint
ALTER TABLE "documents_public" DROP CONSTRAINT "documents_folder_id_nodes_user_id_fk";
--> statement-breakpoint
ALTER TABLE "documents_public" DROP CONSTRAINT "documents_owner_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "nodes" DROP CONSTRAINT "nodes_document_id_documents_id_fk";
--> statement-breakpoint
DROP INDEX IF EXISTS "documents_owner_id_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "documents_folder_id_idx";--> statement-breakpoint
ALTER TABLE "nodes_user" ADD COLUMN "document_id" integer;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "document_resources_private" ADD CONSTRAINT "document_resources_private_document_id_documents_private_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents_private"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "document_resources_private" ADD CONSTRAINT "document_resources_private_resource_id_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "document_resources_public" ADD CONSTRAINT "document_resources_public_document_id_documents_public_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents_public"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "document_resources_public" ADD CONSTRAINT "document_resources_public_resource_id_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "document_resources_private_document_id_idx" ON "document_resources_private" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "document_resources_private_resource_id_idx" ON "document_resources_private" USING btree ("resource_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "document_resources_public_document_id_idx" ON "document_resources_public" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "document_resources_public_resource_id_idx" ON "document_resources_public" USING btree ("resource_id");--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "document_permissions" ADD CONSTRAINT "document_permissions_document_id_documents_public_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents_public"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "nodes" ADD CONSTRAINT "nodes_document_id_documents_public_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents_public"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "nodes_user" ADD CONSTRAINT "nodes_user_document_id_documents_private_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents_private"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_user_document_id_idx" ON "nodes_user" USING btree ("document_id");--> statement-breakpoint
ALTER TABLE "documents_public" DROP COLUMN IF EXISTS "folder_id";--> statement-breakpoint
ALTER TABLE "documents_public" DROP COLUMN IF EXISTS "owner_id";