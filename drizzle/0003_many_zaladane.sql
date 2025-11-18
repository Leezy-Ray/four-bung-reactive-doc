ALTER TABLE "nodes" DROP CONSTRAINT "nodes_document_id_documents_id_fk";
--> statement-breakpoint
ALTER TABLE "nodes" ALTER COLUMN "document_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "nodes" ADD CONSTRAINT "nodes_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
