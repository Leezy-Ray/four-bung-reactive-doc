CREATE INDEX IF NOT EXISTS "document_permissions_document_user_idx" ON "document_permissions" USING btree ("document_id","user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_document_id_idx" ON "nodes" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_parent_sort_idx" ON "nodes" USING btree ("parent_id","sort_order");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_user_document_owner_idx" ON "nodes_user" USING btree ("document_id","owner_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_user_parent_sort_idx" ON "nodes_user" USING btree ("parent_id","sort_order");