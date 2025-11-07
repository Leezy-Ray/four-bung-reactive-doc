CREATE TABLE IF NOT EXISTS "factor_names" (
	"id" serial PRIMARY KEY NOT NULL,
	"factor_name" varchar(100) NOT NULL,
	"description" varchar(100),
	CONSTRAINT "factor_names_factor_name_unique" UNIQUE("factor_name")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "factor_values" (
	"id" serial PRIMARY KEY NOT NULL,
	"factor_id" integer NOT NULL,
	"future_id" integer NOT NULL,
	"date" date NOT NULL,
	"value" numeric NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "future_data" (
	"id" serial PRIMARY KEY NOT NULL,
	"future_code" varchar(50) NOT NULL,
	"chinese_name" varchar(100),
	CONSTRAINT "future_data_future_code_unique" UNIQUE("future_code")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "future_metric_name" (
	"id" serial PRIMARY KEY NOT NULL,
	"metric_name" varchar(100) NOT NULL,
	CONSTRAINT "future_metric_name_metric_name_unique" UNIQUE("metric_name")
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "factor_values" ADD CONSTRAINT "factor_values_factor_id_factor_names_id_fk" FOREIGN KEY ("factor_id") REFERENCES "public"."factor_names"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "factor_values" ADD CONSTRAINT "factor_values_future_id_future_data_id_fk" FOREIGN KEY ("future_id") REFERENCES "public"."future_data"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
