-- 删除所有旧记录（因为用户已清空所有文件）
DELETE FROM "files";--> statement-breakpoint
ALTER TABLE "files" ALTER COLUMN "file_url" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "files" ALTER COLUMN "file_content" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "files" DROP COLUMN IF EXISTS "file_path";