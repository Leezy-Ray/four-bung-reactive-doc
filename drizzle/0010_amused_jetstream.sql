ALTER TABLE "nodes_user" DROP CONSTRAINT "nodes_user_document_id_documents_private_id_fk";
--> statement-breakpoint
ALTER TABLE "nodes_user" ALTER COLUMN "document_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "nodes_user" ADD CONSTRAINT "nodes_user_document_id_documents_private_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents_private"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
