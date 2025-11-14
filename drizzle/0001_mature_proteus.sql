CREATE TABLE IF NOT EXISTS "document_resources" (
	"id" serial PRIMARY KEY NOT NULL,
	"document_id" integer NOT NULL,
	"resource_id" integer NOT NULL,
	"position_in_delta" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "document_resources_document_id_resource_id_unique" UNIQUE("document_id","resource_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"content" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "nodes" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(200) NOT NULL,
	"is_directory" boolean DEFAULT false NOT NULL,
	"parent_id" integer,
	"level" integer DEFAULT 1 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"path" varchar(500),
	"path_segments" jsonb,
	"document_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "nodes_parent_id_title_unique" UNIQUE("parent_id","title")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "resources" (
	"id" serial PRIMARY KEY NOT NULL,
	"type" varchar(20) NOT NULL,
	"image_data" text,
	"image_path" varchar(500),
	"image_mime_type" varchar(50),
	"chart_config" jsonb,
	"file_name" varchar(255),
	"file_size" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "document_resources" ADD CONSTRAINT "document_resources_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "document_resources" ADD CONSTRAINT "document_resources_resource_id_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "nodes" ADD CONSTRAINT "nodes_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "nodes" ADD CONSTRAINT "nodes_parent_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "document_resources_document_id_idx" ON "document_resources" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "document_resources_resource_id_idx" ON "document_resources" USING btree ("resource_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_parent_id_idx" ON "nodes" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_path_idx" ON "nodes" USING btree ("path");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_is_directory_idx" ON "nodes" USING btree ("is_directory");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "resources_type_idx" ON "resources" USING btree ("type");