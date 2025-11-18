DROP INDEX IF EXISTS "nodes_is_directory_idx";--> statement-breakpoint
ALTER TABLE "nodes" DROP COLUMN IF EXISTS "is_directory";