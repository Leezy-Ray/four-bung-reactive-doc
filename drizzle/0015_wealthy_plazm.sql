CREATE TABLE IF NOT EXISTS "trash" (
	"id" serial PRIMARY KEY NOT NULL,
	"document_id" integer NOT NULL,
	"document_type" varchar(20) NOT NULL,
	"node_id" integer,
	"node_type" varchar(20),
	"deleted_by" integer NOT NULL,
	"deleted_at" timestamp DEFAULT now() NOT NULL,
	"original_path" varchar(500),
	"original_parent_id" integer,
	"document_title" varchar(200)
);
--> statement-breakpoint
ALTER TABLE "documents_private" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "documents_public" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "nodes" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "nodes_user" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "trash" ADD CONSTRAINT "trash_deleted_by_users_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "trash_document_id_idx" ON "trash" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "trash_deleted_by_idx" ON "trash" USING btree ("deleted_by");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "trash_deleted_at_idx" ON "trash" USING btree ("deleted_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "trash_document_type_idx" ON "trash" USING btree ("document_type");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "trash_node_id_idx" ON "trash" USING btree ("node_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "documents_private_deleted_at_idx" ON "documents_private" USING btree ("deleted_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "documents_public_deleted_at_idx" ON "documents_public" USING btree ("deleted_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_deleted_at_idx" ON "nodes" USING btree ("deleted_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_user_deleted_at_idx" ON "nodes_user" USING btree ("deleted_at");