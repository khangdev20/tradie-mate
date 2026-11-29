CREATE TYPE "public"."template_status" AS ENUM('draft', 'live', 'retired');--> statement-breakpoint
CREATE TYPE "public"."template_tier" AS ENUM('free', 'paid');--> statement-breakpoint
CREATE TYPE "public"."site_build_status" AS ENUM('queued', 'building', 'live', 'failed');--> statement-breakpoint
CREATE TYPE "public"."site_status" AS ENUM('draft', 'live');--> statement-breakpoint
CREATE TYPE "public"."custom_domain_status" AS ENUM('pending', 'verifying', 'active', 'error');--> statement-breakpoint
CREATE TABLE "templates" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"trades" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tier" "template_tier" DEFAULT 'free' NOT NULL,
	"stripe_price_id" text,
	"preset" jsonb NOT NULL,
	"preview_images" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "template_status" DEFAULT 'draft' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"site_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"document" jsonb NOT NULL,
	"build_status" "site_build_status" DEFAULT 'queued' NOT NULL,
	"r2_prefix" text,
	"build_error" text,
	CONSTRAINT "site_versions_number_unique" UNIQUE("org_id","site_id","number"),
	CONSTRAINT "site_versions_org_site_id_unique" UNIQUE("org_id","site_id","id"),
	CONSTRAINT "site_versions_positive_number" CHECK ("site_versions"."number" > 0)
);
--> statement-breakpoint
CREATE TABLE "sites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"slug" text NOT NULL,
	"template_id" text NOT NULL,
	"draft" jsonb NOT NULL,
	"published_version_id" uuid,
	"status" "site_status" DEFAULT 'draft' NOT NULL,
	CONSTRAINT "sites_slug_unique" UNIQUE("slug"),
	CONSTRAINT "sites_org_unique" UNIQUE("org_id"),
	CONSTRAINT "sites_org_id_unique" UNIQUE("org_id","id")
);
--> statement-breakpoint
CREATE TABLE "site_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"site_id" uuid NOT NULL,
	"r2_key" text NOT NULL,
	"kind" text NOT NULL,
	"width" integer,
	"height" integer,
	"bytes" bigint NOT NULL,
	CONSTRAINT "site_assets_r2_key_unique" UNIQUE("r2_key"),
	CONSTRAINT "site_assets_nonnegative_bytes" CHECK ("site_assets"."bytes" >= 0),
	CONSTRAINT "site_assets_r2_key_prefix" CHECK ("site_assets"."r2_key" like ('sites/' || "site_assets"."site_id"::text || '/%'))
);
--> statement-breakpoint
CREATE TABLE "custom_domains" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"site_id" uuid NOT NULL,
	"hostname" text NOT NULL,
	"status" "custom_domain_status" DEFAULT 'pending' NOT NULL,
	"cf_hostname_id" text,
	CONSTRAINT "custom_domains_hostname_unique" UNIQUE("hostname")
);
--> statement-breakpoint
CREATE TABLE "enquiries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"site_id" uuid NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"message" text NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"job_id" uuid
);
--> statement-breakpoint
CREATE TABLE "traffic_daily" (
	"org_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"site_id" uuid NOT NULL,
	"day" date NOT NULL,
	"source" text NOT NULL,
	"visits" integer DEFAULT 0 NOT NULL,
	"calls" integer DEFAULT 0 NOT NULL,
	"requests" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "traffic_daily_org_id_site_id_day_source_pk" PRIMARY KEY("org_id","site_id","day","source"),
	CONSTRAINT "traffic_daily_nonnegative_counts" CHECK (
    "traffic_daily"."visits" >= 0 and "traffic_daily"."calls" >= 0 and "traffic_daily"."requests" >= 0
  )
);
--> statement-breakpoint
CREATE TABLE "entitlements_cache" (
	"org_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer NOT NULL,
	"flags" jsonb NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entitlements_cache_org_id_pk" PRIMARY KEY("org_id"),
	CONSTRAINT "entitlements_cache_nonnegative_version" CHECK ("entitlements_cache"."version" >= 0)
);
--> statement-breakpoint
CREATE TABLE "event_inbox" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb NOT NULL,
	CONSTRAINT "event_inbox_nonnegative_version" CHECK ("event_inbox"."version" >= 0)
);
--> statement-breakpoint
ALTER TABLE "site_versions" ADD CONSTRAINT "site_versions_site_fk" FOREIGN KEY ("org_id","site_id") REFERENCES "public"."sites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_template_id_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."templates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_published_version_fk" FOREIGN KEY ("org_id","id","published_version_id") REFERENCES "public"."site_versions"("org_id","site_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_assets" ADD CONSTRAINT "site_assets_site_fk" FOREIGN KEY ("org_id","site_id") REFERENCES "public"."sites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_domains" ADD CONSTRAINT "custom_domains_site_fk" FOREIGN KEY ("org_id","site_id") REFERENCES "public"."sites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_site_fk" FOREIGN KEY ("org_id","site_id") REFERENCES "public"."sites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "traffic_daily" ADD CONSTRAINT "traffic_daily_site_fk" FOREIGN KEY ("org_id","site_id") REFERENCES "public"."sites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "site_assets_org_site_idx" ON "site_assets" USING btree ("org_id","site_id");--> statement-breakpoint
CREATE INDEX "custom_domains_org_site_idx" ON "custom_domains" USING btree ("org_id","site_id");--> statement-breakpoint
CREATE INDEX "enquiries_org_site_idx" ON "enquiries" USING btree ("org_id","site_id");--> statement-breakpoint
CREATE INDEX "event_inbox_org_idx" ON "event_inbox" USING btree ("org_id");