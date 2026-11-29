-- ADR-0010: align the Business database schema.
ALTER TYPE "site_status" ADD VALUE 'suspended';
--> statement-breakpoint
ALTER TYPE "site_status" ADD VALUE 'archived';
--> statement-breakpoint
ALTER TYPE "site_build_status" RENAME VALUE 'live' TO 'succeeded';
--> statement-breakpoint
ALTER TYPE "template_tier" ADD VALUE 'premium';
--> statement-breakpoint
CREATE TYPE "public"."site_asset_kind" AS ENUM('photo', 'logo', 'document');
--> statement-breakpoint
CREATE TYPE "public"."enquiry_status" AS ENUM('new', 'replied', 'quoted', 'booked', 'closed', 'spam');
--> statement-breakpoint
CREATE TYPE "public"."traffic_event_kind" AS ENUM('view', 'call_tap', 'quote_request', 'booking', 'payment');
--> statement-breakpoint
CREATE TYPE "public"."idempotency_status" AS ENUM('processing', 'completed', 'failed');
--> statement-breakpoint
-- Recreate this enum so the new label can be used in the partial index in this transaction.
ALTER TYPE "custom_domain_status" RENAME TO "custom_domain_status_before_alignment";
--> statement-breakpoint
CREATE TYPE "public"."custom_domain_status" AS ENUM('pending', 'verifying', 'active', 'error', 'removed');
--> statement-breakpoint
ALTER TABLE "custom_domains" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "custom_domains"
  ALTER COLUMN "status" TYPE "custom_domain_status" USING "status"::text::"custom_domain_status", -- allow: ADR-0010
  ALTER COLUMN "status" SET DEFAULT 'pending';
DROP TYPE "custom_domain_status_before_alignment";
--> statement-breakpoint
ALTER TABLE "sites" DROP CONSTRAINT "sites_org_unique";
--> statement-breakpoint
ALTER TABLE "site_assets" ALTER COLUMN "kind" TYPE "site_asset_kind" USING "kind"::"site_asset_kind"; -- allow: ADR-0010
--> statement-breakpoint
ALTER TABLE "custom_domains" DROP CONSTRAINT "custom_domains_hostname_unique";
--> statement-breakpoint
ALTER TABLE "enquiries" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "enquiries"
  ALTER COLUMN "status" TYPE "enquiry_status" USING "status"::"enquiry_status", -- allow: ADR-0010
  ALTER COLUMN "status" SET DEFAULT 'new';
--> statement-breakpoint
-- Preserve the trade lists of any existing seeded templates.
CREATE FUNCTION pg_temp.adr0010_text_array(input jsonb) RETURNS text[]
LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT ARRAY(SELECT jsonb_array_elements_text(input));
$$;
--> statement-breakpoint
ALTER TABLE "templates" ALTER COLUMN "trades" DROP DEFAULT;
ALTER TABLE "templates"
  ALTER COLUMN "trades" TYPE text[] USING pg_temp.adr0010_text_array("trades"), -- allow: ADR-0010
  ALTER COLUMN "trades" SET DEFAULT '{}'::text[];
--> statement-breakpoint
ALTER TABLE "sites"
	ADD COLUMN "draft_revision" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "site_versions"
	ADD COLUMN "queued_at" timestamp with time zone DEFAULT now() NOT NULL,
	ADD COLUMN "built_at" timestamp with time zone,
	ADD COLUMN "published_at" timestamp with time zone,
	ADD COLUMN "published_by_profile_id" uuid;
--> statement-breakpoint
ALTER TABLE "site_assets"
	ADD COLUMN "alt_text" text,
	ADD COLUMN "content_type" text,
	ADD COLUMN "sha256" text,
	ADD COLUMN "deleted_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "custom_domains"
	ADD COLUMN "verification_token" text,
	ADD COLUMN "last_checked_at" timestamp with time zone,
	ADD COLUMN "verified_at" timestamp with time zone,
	ADD COLUMN "error_code" text,
	ADD COLUMN "ssl_status" text,
	ADD COLUMN "apple_pay_registered_at" timestamp with time zone,
	ADD COLUMN "is_primary" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "enquiries"
	ADD COLUMN "email" text,
	ADD COLUMN "preferred_time" timestamp with time zone,
	ADD COLUMN "source" text,
	ADD COLUMN "page_path" text,
	ADD COLUMN "customer_id" uuid,
	ADD COLUMN "replied_at" timestamp with time zone,
	ADD COLUMN "closed_reason" text,
	ADD COLUMN "redacted_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "traffic_daily"
	ADD COLUMN "page_views" integer DEFAULT 0 NOT NULL,
	ADD COLUMN "unique_visitors" integer DEFAULT 0 NOT NULL,
	ADD COLUMN "quote_requests" integer DEFAULT 0 NOT NULL,
	ADD COLUMN "bookings" integer DEFAULT 0 NOT NULL,
	ADD COLUMN "paid_online_cents" bigint DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "event_inbox"
	ADD COLUMN "received_at" timestamp with time zone DEFAULT now() NOT NULL,
	ADD COLUMN "applied_at" timestamp with time zone,
	ADD COLUMN "error" text;
--> statement-breakpoint
ALTER TABLE "templates"
	ADD COLUMN "price_cents" integer DEFAULT 0 NOT NULL,
	ADD COLUMN "currency" text DEFAULT 'AUD' NOT NULL,
	ADD COLUMN "preset_version" integer DEFAULT 1 NOT NULL,
	ADD COLUMN "sort_order" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_slug_check" CHECK ("sites"."slug" ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$');
--> statement-breakpoint
ALTER TABLE "site_assets" ADD CONSTRAINT "site_assets_sha256_check" CHECK ("site_assets"."sha256" ~ '^[0-9a-f]{64}$');
--> statement-breakpoint
ALTER TABLE "custom_domains" ADD CONSTRAINT "custom_domains_hostname_check" CHECK ("custom_domains"."hostname" = lower("custom_domains"."hostname"));
--> statement-breakpoint
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_source_check" CHECK ("enquiries"."source" in ('search', 'direct', 'social', 'tradiemate', 'referral', 'other'));
--> statement-breakpoint
ALTER TABLE "traffic_daily" ADD CONSTRAINT "traffic_daily_source_check" CHECK ("traffic_daily"."source" in ('search', 'direct', 'social', 'tradiemate', 'referral', 'other'));
--> statement-breakpoint
ALTER TABLE "traffic_daily" ADD CONSTRAINT "traffic_daily_measures_check" CHECK (
    "traffic_daily"."page_views" >= 0 and "traffic_daily"."unique_visitors" >= 0 and "traffic_daily"."quote_requests" >= 0
    and "traffic_daily"."bookings" >= 0 and "traffic_daily"."paid_online_cents" >= 0
  );
--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_price_cents_check" CHECK ("templates"."price_cents" >= 0);
--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_preset_version_check" CHECK ("templates"."preset_version" > 0);
--> statement-breakpoint
ALTER TABLE "site_versions" ADD CONSTRAINT "site_versions_org_id_id_key" UNIQUE("org_id","id");
--> statement-breakpoint
ALTER TABLE "site_assets" ADD CONSTRAINT "site_assets_org_id_id_key" UNIQUE("org_id","id");
--> statement-breakpoint
ALTER TABLE "site_assets" ADD CONSTRAINT "site_assets_org_id_site_id_sha256_key" UNIQUE("org_id","site_id","sha256");
--> statement-breakpoint
ALTER TABLE "custom_domains" ADD CONSTRAINT "custom_domains_org_id_id_key" UNIQUE("org_id","id");
--> statement-breakpoint
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_org_id_id_key" UNIQUE("org_id","id");
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "domain_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"domain_id" uuid NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dns_ok" boolean NOT NULL,
	"ssl_ok" boolean NOT NULL,
	"error_code" text,
	CONSTRAINT "domain_checks_org_id_id_key" UNIQUE("org_id","id")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "enquiry_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"enquiry_id" uuid NOT NULL,
	"r2_key" text NOT NULL,
	"bytes" bigint NOT NULL,
	CONSTRAINT "enquiry_photos_org_id_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "enquiry_photos_r2_key_key" UNIQUE("r2_key"),
	CONSTRAINT "enquiry_photos_bytes_check" CHECK ("enquiry_photos"."bytes" >= 0)
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "site_slugs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"site_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"is_current" boolean DEFAULT true NOT NULL,
	"retired_at" timestamp with time zone,
	CONSTRAINT "site_slugs_org_id_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "site_slugs_slug_key" UNIQUE("slug"),
	CONSTRAINT "site_slugs_slug_check" CHECK ("site_slugs"."slug" ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$')
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "digest_sends" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"week_start" date NOT NULL,
	"sent_at" timestamp with time zone,
	"opened_at" timestamp with time zone,
	CONSTRAINT "digest_sends_org_id_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "digest_sends_org_id_week_start_key" UNIQUE("org_id","week_start")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "org_daily_facts" (
	"org_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"day" date NOT NULL,
	"job_type_id" uuid NOT NULL,
	"jobs_done" integer DEFAULT 0 NOT NULL,
	"revenue_cents" bigint DEFAULT 0 NOT NULL,
	"cost_cents" bigint DEFAULT 0 NOT NULL,
	"labour_minutes" integer DEFAULT 0 NOT NULL,
	"driving_minutes" integer DEFAULT 0 NOT NULL,
	"quotes_sent" integer DEFAULT 0 NOT NULL,
	"quotes_won" integer DEFAULT 0 NOT NULL,
	"enquiries" integer DEFAULT 0 NOT NULL,
	"paid_online_cents" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "org_daily_facts_org_id_day_job_type_id_pk" PRIMARY KEY("org_id","day","job_type_id"),
	CONSTRAINT "org_daily_facts_counts_check" CHECK (
    "org_daily_facts"."jobs_done" >= 0 and "org_daily_facts"."labour_minutes" >= 0 and "org_daily_facts"."driving_minutes" >= 0
    and "org_daily_facts"."quotes_sent" >= 0 and "org_daily_facts"."quotes_won" >= 0 and "org_daily_facts"."enquiries" >= 0
  )
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "traffic_events" (
	"id" uuid NOT NULL,
	"org_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"kind" "traffic_event_kind" NOT NULL,
	"path" text,
	"source" text,
	"device" text,
	"visitor_hash" text,
	CONSTRAINT "traffic_events_id_occurred_at_pk" PRIMARY KEY("id","occurred_at"),
	CONSTRAINT "traffic_events_org_id_id_occurred_at_key" UNIQUE("org_id","id","occurred_at"),
	CONSTRAINT "traffic_events_source_check" CHECK ("traffic_events"."source" in ('search', 'direct', 'social', 'tradiemate', 'referral', 'other'))
) PARTITION BY RANGE ("occurred_at");
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "audit_log" (
	"id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"org_id" uuid NOT NULL,
	"account_id" uuid,
	"profile_id" uuid,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid,
	"changes" jsonb,
	"request_id" text NOT NULL,
	"source" text NOT NULL,
	"ip_hash" text,
	CONSTRAINT "audit_log_id_at_pk" PRIMARY KEY("id","at"),
	CONSTRAINT "audit_log_org_id_id_at_key" UNIQUE("org_id","id","at"),
	CONSTRAINT "audit_log_source_check" CHECK ("audit_log"."source" in ('app', 'panel', 'website', 'webhook', 'worker'))
) PARTITION BY RANGE ("at");
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "idempotency_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid,
	"scope" text NOT NULL,
	"key" text NOT NULL,
	"request_hash" text NOT NULL,
	"status" "idempotency_status" DEFAULT 'processing' NOT NULL,
	"response" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "idempotency_keys_org_id_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "idempotency_keys_scope_key_key" UNIQUE("scope","key"),
	CONSTRAINT "idempotency_keys_expires_at_check" CHECK ("idempotency_keys"."expires_at" > "idempotency_keys"."created_at")
);
--> statement-breakpoint
ALTER TABLE "domain_checks" ADD CONSTRAINT "domain_checks_domain_fk" FOREIGN KEY ("org_id","domain_id") REFERENCES "public"."custom_domains"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "enquiry_photos" ADD CONSTRAINT "enquiry_photos_enquiry_fk" FOREIGN KEY ("org_id","enquiry_id") REFERENCES "public"."enquiries"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "site_slugs" ADD CONSTRAINT "site_slugs_site_fk" FOREIGN KEY ("org_id","site_id") REFERENCES "public"."sites"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "traffic_events" ADD CONSTRAINT "traffic_events_site_fk" FOREIGN KEY ("org_id","site_id") REFERENCES "public"."sites"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "templates_trades_idx" ON "templates" USING gin ("trades");
--> statement-breakpoint
CREATE UNIQUE INDEX "custom_domains_hostname_active_key" ON "custom_domains" USING btree ("hostname") WHERE "custom_domains"."status" <> 'removed';
--> statement-breakpoint
CREATE INDEX "enquiries_org_id_status_created_at_idx" ON "enquiries" USING btree ("org_id","status","created_at" DESC NULLS LAST);
--> statement-breakpoint
CREATE INDEX "domain_checks_org_id_domain_id_checked_at_idx" ON "domain_checks" USING btree ("org_id","domain_id","checked_at" DESC NULLS LAST);
--> statement-breakpoint
CREATE INDEX "enquiry_photos_org_id_enquiry_id_idx" ON "enquiry_photos" USING btree ("org_id","enquiry_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "site_slugs_org_id_site_id_current_key" ON "site_slugs" USING btree ("org_id","site_id") WHERE "site_slugs"."is_current";
--> statement-breakpoint
CREATE INDEX "traffic_events_org_id_site_id_occurred_at_idx" ON "traffic_events" USING btree ("org_id","site_id","occurred_at");
--> statement-breakpoint
CREATE INDEX "audit_log_org_id_at_idx" ON "audit_log" USING btree ("org_id","at" DESC NULLS LAST);
--> statement-breakpoint
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys" USING btree ("expires_at");
--> statement-breakpoint
-- Create monthly partitions using UTC boundaries. Drain overlapping rows from
-- the default partition before creating a partition for a month it already covers.
CREATE FUNCTION ensure_monthly_partitions(parent_table regclass, months_ahead integer)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  first_month date := date_trunc('month', now() AT TIME ZONE 'UTC')::date;
  parent_schema name;
  parent_name name;
  month_start date;
  month_end date;
BEGIN
  SELECT n.nspname, c.relname INTO STRICT parent_schema, parent_name
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.oid = parent_table;

  FOR month_offset IN 0..months_ahead LOOP
    month_start := first_month + make_interval(months => month_offset);
    month_end := month_start + interval '1 month';
    EXECUTE format(
      'CREATE TABLE IF NOT EXISTS %I.%I PARTITION OF %I.%I FOR VALUES FROM (%L) TO (%L)',
      parent_schema, parent_name || '_' || to_char(month_start, 'YYYY_MM'),
      parent_schema, parent_name,
      month_start::text || ' 00:00:00+00', month_end::text || ' 00:00:00+00'
    );
  END LOOP;
END;
$$;
--> statement-breakpoint
SELECT ensure_monthly_partitions('audit_log', 2);
--> statement-breakpoint
CREATE TABLE "audit_log_default" PARTITION OF "audit_log" DEFAULT;
--> statement-breakpoint
SELECT ensure_monthly_partitions('traffic_events', 2);
--> statement-breakpoint
CREATE TABLE "traffic_events_default" PARTITION OF "traffic_events" DEFAULT;
--> statement-breakpoint
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "custom_domains"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "digest_sends"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "enquiries"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "enquiry_photos"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "entitlements_cache"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "event_inbox"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "org_daily_facts"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "site_assets"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "site_slugs"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "site_versions"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "sites"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "templates"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "traffic_daily"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE FUNCTION reject_append_only_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = '55000';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER reject_append_only_change BEFORE UPDATE OR DELETE ON "audit_log"
FOR EACH ROW EXECUTE FUNCTION reject_append_only_change();
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON "audit_log" FROM PUBLIC;
--> statement-breakpoint
CREATE VIEW "site_activity_log" WITH (security_invoker = true) AS
SELECT "id", "org_id", "entity_id" AS "site_id", "profile_id", "action", "at"
FROM "audit_log"
WHERE "entity" = 'site' AND "entity_id" IS NOT NULL
OFFSET 0;
REVOKE INSERT, UPDATE, DELETE ON "site_activity_log" FROM PUBLIC;
