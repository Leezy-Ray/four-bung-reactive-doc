DROP TABLE IF EXISTS "folder_permissions" CASCADE;--> statement-breakpoint
ALTER TABLE "folders" RENAME TO "nodes_user";--> statement-breakpoint
ALTER TABLE "documents" DROP CONSTRAINT "documents_folder_id_folders_id_fk";
--> statement-breakpoint
ALTER TABLE "nodes_user" DROP CONSTRAINT "folders_owner_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "nodes_user" DROP CONSTRAINT "folders_parent_id_fk";
--> statement-breakpoint
DROP INDEX IF EXISTS "folders_owner_id_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "folders_parent_id_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "folders_path_idx";--> statement-breakpoint
ALTER TABLE "nodes_user" ALTER COLUMN "owner_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "documents" ADD CONSTRAINT "documents_folder_id_nodes_user_id_fk" FOREIGN KEY ("folder_id") REFERENCES "public"."nodes_user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "nodes_user" ADD CONSTRAINT "nodes_user_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "nodes_user" ADD CONSTRAINT "nodes_user_parent_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."nodes_user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_user_owner_id_idx" ON "nodes_user" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_user_parent_id_idx" ON "nodes_user" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_user_path_idx" ON "nodes_user" USING btree ("path");--> statement-breakpoint
ALTER TABLE "nodes_user" DROP COLUMN IF EXISTS "type";