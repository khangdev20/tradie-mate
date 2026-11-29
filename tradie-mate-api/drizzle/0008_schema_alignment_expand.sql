-- ADR-0010: expand Core without backfill in a single Drizzle transaction.
-- Preflight the target before release. If duplicate keys remain, defer the raw_webhooks
-- unique index to the payment ADR and remove its preflight and Drizzle declaration.
DO $$
DECLARE
  duplicate_groups bigint;
BEGIN
  SELECT count(*) INTO duplicate_groups
  FROM (
    SELECT provider, event_id
    FROM raw_webhooks
    WHERE event_id IS NOT NULL
    GROUP BY provider, event_id
    HAVING count(*) > 1
  ) duplicates;

  IF duplicate_groups > 0 THEN
    RAISE EXCEPTION 'Found % duplicate raw_webhooks keys before ADR-0010', duplicate_groups
      USING HINT = 'Omit the raw_webhooks unique index from this migration and defer it to the payment ADR.';
  END IF;

  IF to_regclass('public.organisations') IS NULL THEN
    ALTER TABLE "tradie_groups" RENAME TO "organisations";
  END IF;
END;
$$;
--> statement-breakpoint
DO $$
BEGIN
  CREATE TYPE "public"."invoice_item_kind" AS ENUM('labour', 'material', 'call_out');
EXCEPTION WHEN duplicate_object THEN
  NULL;
END;
$$;
--> statement-breakpoint
DO $$
BEGIN
  CREATE TYPE "public"."organisation_kind" AS ENUM('personal', 'business');
EXCEPTION WHEN duplicate_object THEN
  NULL;
END;
$$;
--> statement-breakpoint
ALTER TABLE "organisations"
	ADD COLUMN IF NOT EXISTS "kind" "organisation_kind",
	ADD COLUMN IF NOT EXISTS "timezone" text DEFAULT 'Australia/Brisbane',
	ADD COLUMN IF NOT EXISTS "abn" text,
	ADD COLUMN IF NOT EXISTS "gst_registered" boolean DEFAULT false,
	ADD COLUMN IF NOT EXISTS "seat_limit" integer;
--> statement-breakpoint
ALTER TABLE "customers"
	ADD COLUMN IF NOT EXISTS "org_id" uuid;
--> statement-breakpoint
ALTER TABLE "jobs"
	ADD COLUMN IF NOT EXISTS "org_id" uuid,
	ADD COLUMN IF NOT EXISTS "assigned_profile_id" uuid,
	ADD COLUMN IF NOT EXISTS "job_type_id" uuid,
	ADD COLUMN IF NOT EXISTS "quoted_minutes" integer,
	ADD COLUMN IF NOT EXISTS "callback_of_job_id" uuid;
--> statement-breakpoint
ALTER TABLE "invoices"
	ADD COLUMN IF NOT EXISTS "org_id" uuid,
	ADD COLUMN IF NOT EXISTS "gst_registered_at_issue" boolean,
	ADD COLUMN IF NOT EXISTS "locked_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "reviews"
	ADD COLUMN IF NOT EXISTS "org_id" uuid,
	ADD COLUMN IF NOT EXISTS "source" text;
--> statement-breakpoint
ALTER TABLE "payouts"
	ADD COLUMN IF NOT EXISTS "org_id" uuid;
--> statement-breakpoint
ALTER TABLE "payment_events"
	ADD COLUMN IF NOT EXISTS "org_id" uuid;
--> statement-breakpoint
ALTER TABLE "notifications"
	ADD COLUMN IF NOT EXISTS "org_id" uuid;
--> statement-breakpoint
ALTER TABLE "earnings_summaries"
	ADD COLUMN IF NOT EXISTS "org_id" uuid;
--> statement-breakpoint
ALTER TABLE "parts_library_items"
	ADD COLUMN IF NOT EXISTS "org_id" uuid;
--> statement-breakpoint
ALTER TABLE "invoice_items"
	ADD COLUMN IF NOT EXISTS "gst_cents" integer,
	ADD COLUMN IF NOT EXISTS "gst_free" boolean DEFAULT false,
	ADD COLUMN IF NOT EXISTS "cost_cents" integer,
	ADD COLUMN IF NOT EXISTS "kind" "invoice_item_kind";
--> statement-breakpoint
ALTER TABLE "raw_webhooks"
	ADD COLUMN IF NOT EXISTS "attempts_count" integer DEFAULT 0;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "customers_org_id_phone_idx" ON "customers" USING btree ("org_id","phone");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "jobs_org_id_scheduled_at_idx" ON "jobs" USING btree ("org_id","scheduled_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "invoices_org_id_created_at_idx" ON "invoices" USING btree ("org_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "reviews_org_id_created_at_idx" ON "reviews" USING btree ("org_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_org_id_created_at_idx" ON "notifications" USING btree ("org_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "earnings_summaries_org_id_period_type_period_start_idx" ON "earnings_summaries" USING btree ("org_id","period_type","period_start");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_events_org_id_invoice_id_created_at_idx" ON "payment_events" USING btree ("org_id","invoice_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payouts_org_id_created_at_idx" ON "payouts" USING btree ("org_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "parts_library_items_org_id_trade_type_is_active_sort_order_idx" ON "parts_library_items" USING btree ("org_id","trade_type","is_active","sort_order");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "raw_webhooks_provider_event_id_key" ON "raw_webhooks" USING btree ("provider","event_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "customers_org_id_id_key" ON "customers" ("org_id", "id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "jobs_org_id_id_key" ON "jobs" ("org_id", "id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "invoices_org_id_id_key" ON "invoices" ("org_id", "id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "reviews_org_id_id_key" ON "reviews" ("org_id", "id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "payouts_org_id_id_key" ON "payouts" ("org_id", "id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "payment_events_org_id_id_key" ON "payment_events" ("org_id", "id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "notifications_org_id_id_key" ON "notifications" ("org_id", "id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "earnings_summaries_org_id_id_key" ON "earnings_summaries" ("org_id", "id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "parts_library_items_org_id_id_key" ON "parts_library_items" ("org_id", "id");
--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_org_id_id_key"
	UNIQUE USING INDEX "customers_org_id_id_key";
--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_org_id_id_key"
	UNIQUE USING INDEX "jobs_org_id_id_key";
--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_org_id_id_key"
	UNIQUE USING INDEX "invoices_org_id_id_key";
--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_org_id_id_key"
	UNIQUE USING INDEX "reviews_org_id_id_key";
--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_org_id_id_key"
	UNIQUE USING INDEX "payouts_org_id_id_key";
--> statement-breakpoint
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_org_id_id_key"
	UNIQUE USING INDEX "payment_events_org_id_id_key";
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_org_id_id_key"
	UNIQUE USING INDEX "notifications_org_id_id_key";
--> statement-breakpoint
ALTER TABLE "earnings_summaries" ADD CONSTRAINT "earnings_summaries_org_id_id_key"
	UNIQUE USING INDEX "earnings_summaries_org_id_id_key";
--> statement-breakpoint
ALTER TABLE "parts_library_items" ADD CONSTRAINT "parts_library_items_org_id_id_key"
	UNIQUE USING INDEX "parts_library_items_org_id_id_key";
--> statement-breakpoint
CREATE TYPE "public"."profile_role" AS ENUM('owner', 'manager', 'tradie');
--> statement-breakpoint
CREATE TYPE "public"."profile_status" AS ENUM('invited', 'active', 'removed');
--> statement-breakpoint
CREATE TYPE "public"."quote_event_kind" AS ENUM('sent', 'opened', 'accepted', 'declined', 'expired');
--> statement-breakpoint
CREATE TYPE "public"."quote_status" AS ENUM('draft', 'sent', 'accepted', 'declined', 'expired');
--> statement-breakpoint
CREATE TYPE "public"."job_media_kind" AS ENUM('before', 'after', 'receipt');
--> statement-breakpoint
CREATE TYPE "public"."job_time_kind" AS ENUM('driving', 'on_site');
--> statement-breakpoint
CREATE TYPE "public"."payment_attempt_status" AS ENUM('created', 'processing', 'succeeded', 'failed', 'canceled');
--> statement-breakpoint
CREATE TYPE "public"."payment_ledger_kind" AS ENUM('charge', 'refund', 'dispute', 'dispute_won', 'cash', 'adjustment');
--> statement-breakpoint
CREATE TYPE "public"."purchase_kind" AS ENUM('template');
--> statement-breakpoint
CREATE TYPE "public"."idempotency_status" AS ENUM('processing', 'completed', 'failed');
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "account_busy_times" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"source_org_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "account_busy_times_source_org_id_id_key" UNIQUE("source_org_id","id")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "profile_document_shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"profile_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_document_shares_org_id_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "profile_document_shares_org_id_profile_id_document_id_key" UNIQUE("org_id","profile_id","document_id")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"role" "profile_role" NOT NULL,
	"display_name" text NOT NULL,
	"phone" text,
	"cost_rate_cents" integer,
	"status" "profile_status" DEFAULT 'invited' NOT NULL,
	"removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_org_id_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "profiles_org_id_account_id_key" UNIQUE("org_id","account_id")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "job_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"repeat_every_days" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_types_org_id_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "job_types_org_id_name_key" UNIQUE("org_id","name")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "quote_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"quote_id" uuid NOT NULL,
	"kind" "quote_event_kind" NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"reason" text,
	CONSTRAINT "quote_events_org_id_id_key" UNIQUE("org_id","id")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "quote_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"quote_id" uuid NOT NULL,
	"description" text NOT NULL,
	"qty" numeric(10, 3) NOT NULL,
	"unit" text DEFAULT 'item' NOT NULL,
	"kind" "invoice_item_kind" NOT NULL,
	"unit_price_cents" integer NOT NULL,
	"line_total_cents" integer NOT NULL,
	"gst_cents" integer NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quote_items_org_id_id_key" UNIQUE("org_id","id")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"job_id" uuid,
	"invoice_id" uuid,
	"status" "quote_status" DEFAULT 'draft' NOT NULL,
	"total_cents" integer NOT NULL,
	"gst_cents" integer NOT NULL,
	"currency" text DEFAULT 'AUD' NOT NULL,
	"valid_until" date,
	"link_token" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quotes_org_id_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "quotes_link_token_key" UNIQUE("link_token")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "job_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"file_key" text NOT NULL,
	"kind" "job_media_kind" NOT NULL,
	"show_on_site" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_media_org_id_id_key" UNIQUE("org_id","id")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "job_time_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"profile_id" uuid NOT NULL,
	"kind" "job_time_kind" NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_time_entries_org_id_id_key" UNIQUE("org_id","id")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "service_reminders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"job_type_id" uuid NOT NULL,
	"due_on" date NOT NULL,
	"sent_at" timestamp with time zone,
	"booked_job_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "service_reminders_org_id_id_key" UNIQUE("org_id","id")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"supplier" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"gst_cents" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'AUD' NOT NULL,
	"spent_on" date NOT NULL,
	"job_id" uuid,
	"receipt_file" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expenses_org_id_id_key" UNIQUE("org_id","id")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "invoice_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	"business_name" text NOT NULL,
	"abn" text,
	"gst_registered" boolean NOT NULL,
	"sent_at" timestamp with time zone NOT NULL,
	CONSTRAINT "invoice_revisions_org_id_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "invoice_revisions_invoice_id_revision_key" UNIQUE("invoice_id","revision")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "org_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"plan" text NOT NULL,
	"seats" integer NOT NULL,
	"provider" text NOT NULL,
	"external_id" text NOT NULL,
	"status" text NOT NULL,
	"current_period_end" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "org_subscriptions_org_id_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "org_subscriptions_org_id_key" UNIQUE("org_id")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "payment_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"provider_account_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"external_id" text,
	"amount_cents" integer NOT NULL,
	"currency" text DEFAULT 'AUD' NOT NULL,
	"method" text NOT NULL,
	"status" "payment_attempt_status" DEFAULT 'created' NOT NULL,
	"request_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_attempts_org_id_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "payment_attempts_provider_external_id_key" UNIQUE("provider","external_id")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "payment_ledger" (
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"kind" "payment_ledger_kind" NOT NULL,
	"amount_cents" integer NOT NULL,
	"gst_cents" integer DEFAULT 0 NOT NULL,
	"fee_cents" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'AUD' NOT NULL,
	"provider" text NOT NULL,
	"external_id" text,
	"attempt_id" uuid,
	"invoice_id" uuid NOT NULL,
	"recorded_by_profile_id" uuid,
	"request_id" text NOT NULL,
	"provider_data" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_ledger_org_id_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "payment_ledger_provider_external_id_key" UNIQUE("provider","external_id")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "payment_provider_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"external_account_id" text NOT NULL,
	"status" text NOT NULL,
	"capabilities" text[] DEFAULT '{}'::text[] NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_provider_accounts_org_id_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "payment_provider_accounts_provider_external_account_id_key" UNIQUE("provider","external_account_id")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "purchases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"kind" "purchase_kind" NOT NULL,
	"item_id" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"gst_cents" integer NOT NULL,
	"currency" text DEFAULT 'AUD' NOT NULL,
	"provider" text NOT NULL,
	"external_id" text NOT NULL,
	"refunded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchases_org_id_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "purchases_provider_external_id_key" UNIQUE("provider","external_id")
);
--> statement-breakpoint
-- ADR-0010: expand only, no reader yet
CREATE TABLE "reconciliation_issues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"external_id" text NOT NULL,
	"kind" text NOT NULL,
	"detail" jsonb NOT NULL,
	"raised_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by_profile_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reconciliation_issues_org_id_id_key" UNIQUE("org_id","id")
);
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
	CONSTRAINT "audit_log_org_id_id_at_key" UNIQUE("org_id","id","at")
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
	CONSTRAINT "idempotency_keys_scope_key_key" UNIQUE("scope","key")
);
--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_organisations_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_organisations_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_assigned_profile_fk" FOREIGN KEY ("org_id","assigned_profile_id") REFERENCES "public"."profiles"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_job_type_fk" FOREIGN KEY ("org_id","job_type_id") REFERENCES "public"."job_types"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_callback_fk" FOREIGN KEY ("org_id","callback_of_job_id") REFERENCES "public"."jobs"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_organisations_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_organisations_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_jobs_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_organisations_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "earnings_summaries" ADD CONSTRAINT "earnings_summaries_organisations_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_organisations_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_organisations_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "parts_library_items" ADD CONSTRAINT "parts_library_items_organisations_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "account_busy_times" ADD CONSTRAINT "account_busy_times_source_org_id_organisations_id_fk" FOREIGN KEY ("source_org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "account_busy_times" ADD CONSTRAINT "account_busy_times_profile_account_fk" FOREIGN KEY ("source_org_id","account_id") REFERENCES "public"."profiles"("org_id","account_id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "profile_document_shares" ADD CONSTRAINT "profile_document_shares_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "profile_document_shares" ADD CONSTRAINT "profile_document_shares_document_id_trade_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."trade_documents"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "profile_document_shares" ADD CONSTRAINT "profile_document_shares_profile_fk" FOREIGN KEY ("org_id","profile_id") REFERENCES "public"."profiles"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_account_id_tradies_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."tradies"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "job_types" ADD CONSTRAINT "job_types_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "quote_events" ADD CONSTRAINT "quote_events_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "quote_events" ADD CONSTRAINT "quote_events_quote_fk" FOREIGN KEY ("org_id","quote_id") REFERENCES "public"."quotes"("org_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_quote_fk" FOREIGN KEY ("org_id","quote_id") REFERENCES "public"."quotes"("org_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_customer_fk" FOREIGN KEY ("org_id","customer_id") REFERENCES "public"."customers"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_job_fk" FOREIGN KEY ("org_id","job_id") REFERENCES "public"."jobs"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_invoice_fk" FOREIGN KEY ("org_id","invoice_id") REFERENCES "public"."invoices"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "job_media" ADD CONSTRAINT "job_media_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "job_media" ADD CONSTRAINT "job_media_job_fk" FOREIGN KEY ("org_id","job_id") REFERENCES "public"."jobs"("org_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "job_time_entries" ADD CONSTRAINT "job_time_entries_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "job_time_entries" ADD CONSTRAINT "job_time_entries_job_fk" FOREIGN KEY ("org_id","job_id") REFERENCES "public"."jobs"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "job_time_entries" ADD CONSTRAINT "job_time_entries_profile_fk" FOREIGN KEY ("org_id","profile_id") REFERENCES "public"."profiles"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "service_reminders" ADD CONSTRAINT "service_reminders_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "service_reminders" ADD CONSTRAINT "service_reminders_customer_fk" FOREIGN KEY ("org_id","customer_id") REFERENCES "public"."customers"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "service_reminders" ADD CONSTRAINT "service_reminders_job_type_fk" FOREIGN KEY ("org_id","job_type_id") REFERENCES "public"."job_types"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "service_reminders" ADD CONSTRAINT "service_reminders_booked_job_fk" FOREIGN KEY ("org_id","booked_job_id") REFERENCES "public"."jobs"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_job_fk" FOREIGN KEY ("org_id","job_id") REFERENCES "public"."jobs"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "invoice_revisions" ADD CONSTRAINT "invoice_revisions_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "invoice_revisions" ADD CONSTRAINT "invoice_revisions_invoice_fk" FOREIGN KEY ("org_id","invoice_id") REFERENCES "public"."invoices"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "org_subscriptions" ADD CONSTRAINT "org_subscriptions_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_invoice_fk" FOREIGN KEY ("org_id","invoice_id") REFERENCES "public"."invoices"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_provider_account_fk" FOREIGN KEY ("org_id","provider_account_id") REFERENCES "public"."payment_provider_accounts"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "payment_ledger" ADD CONSTRAINT "payment_ledger_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "payment_ledger" ADD CONSTRAINT "payment_ledger_attempt_fk" FOREIGN KEY ("org_id","attempt_id") REFERENCES "public"."payment_attempts"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "payment_ledger" ADD CONSTRAINT "payment_ledger_invoice_fk" FOREIGN KEY ("org_id","invoice_id") REFERENCES "public"."invoices"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "payment_ledger" ADD CONSTRAINT "payment_ledger_profile_fk" FOREIGN KEY ("org_id","recorded_by_profile_id") REFERENCES "public"."profiles"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "payment_provider_accounts" ADD CONSTRAINT "payment_provider_accounts_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "reconciliation_issues" ADD CONSTRAINT "reconciliation_issues_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "reconciliation_issues" ADD CONSTRAINT "reconciliation_issues_profile_fk" FOREIGN KEY ("org_id","resolved_by_profile_id") REFERENCES "public"."profiles"("org_id","id") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "account_busy_times" ADD CONSTRAINT "account_busy_times_ends_at_check" CHECK ("account_busy_times"."ends_at" > "account_busy_times"."starts_at") NOT VALID;
--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_phone_check" CHECK ("profiles"."phone" ~ '^\+[1-9][0-9]{1,14}$') NOT VALID;
--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_cost_rate_cents_check" CHECK ("profiles"."cost_rate_cents" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "job_types" ADD CONSTRAINT "job_types_repeat_every_days_check" CHECK ("job_types"."repeat_every_days" > 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_qty_check" CHECK ("quote_items"."qty" > 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_unit_price_cents_check" CHECK ("quote_items"."unit_price_cents" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_gst_cents_check" CHECK ("quote_items"."gst_cents" between 0 and "quote_items"."line_total_cents") NOT VALID;
--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_total_cents_check" CHECK ("quotes"."total_cents" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_gst_cents_check" CHECK ("quotes"."gst_cents" between 0 and "quotes"."total_cents") NOT VALID;
--> statement-breakpoint
ALTER TABLE "job_time_entries" ADD CONSTRAINT "job_time_entries_ended_at_check" CHECK ("job_time_entries"."ended_at" >= "job_time_entries"."started_at") NOT VALID;
--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_gst_cents_check" CHECK ("expenses"."gst_cents" between 0 and "expenses"."amount_cents") NOT VALID;
--> statement-breakpoint
ALTER TABLE "invoice_revisions" ADD CONSTRAINT "invoice_revisions_revision_check" CHECK ("invoice_revisions"."revision" > 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "invoice_revisions" ADD CONSTRAINT "invoice_revisions_abn_check" CHECK ("invoice_revisions"."abn" ~ '^[0-9]{11}$') NOT VALID;
--> statement-breakpoint
ALTER TABLE "org_subscriptions" ADD CONSTRAINT "org_subscriptions_seats_check" CHECK ("org_subscriptions"."seats" > 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "org_subscriptions" ADD CONSTRAINT "org_subscriptions_provider_check" CHECK ("org_subscriptions"."provider" = 'stripe') NOT VALID;
--> statement-breakpoint
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_provider_check" CHECK ("payment_attempts"."provider" = 'stripe') NOT VALID;
--> statement-breakpoint
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_method_check" CHECK ("payment_attempts"."method" in ('card', 'card_present', 'bank_transfer')) NOT VALID;
--> statement-breakpoint
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_amount_cents_check" CHECK ("payment_attempts"."amount_cents" > 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "payment_ledger" ADD CONSTRAINT "payment_ledger_provider_check" CHECK ("payment_ledger"."provider" in ('stripe', 'manual')) NOT VALID;
--> statement-breakpoint
ALTER TABLE "payment_provider_accounts" ADD CONSTRAINT "payment_provider_accounts_provider_check" CHECK ("payment_provider_accounts"."provider" = 'stripe') NOT VALID;
--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_gst_cents_check" CHECK ("purchases"."gst_cents" between 0 and "purchases"."amount_cents") NOT VALID;
--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_provider_check" CHECK ("purchases"."provider" = 'stripe') NOT VALID;
--> statement-breakpoint
ALTER TABLE "reconciliation_issues" ADD CONSTRAINT "reconciliation_issues_provider_check" CHECK ("reconciliation_issues"."provider" = 'stripe') NOT VALID;
--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_source_check" CHECK ("audit_log"."source" in ('app', 'panel', 'website', 'webhook', 'worker')) NOT VALID;
--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_expires_at_check" CHECK ("idempotency_keys"."expires_at" > "idempotency_keys"."created_at") NOT VALID;
--> statement-breakpoint
ALTER TABLE "organisations" ADD CONSTRAINT "organisations_abn_check" CHECK ("organisations"."abn" ~ '^[0-9]{11}$') NOT VALID;
--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_quoted_minutes_check" CHECK ("jobs"."quoted_minutes" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_rating_check" CHECK ("reviews"."rating" between 1 and 5) NOT VALID;
--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_source_check" CHECK ("reviews"."source" in ('in_app', 'google')) NOT VALID;
--> statement-breakpoint
CREATE INDEX "account_busy_times_account_id_starts_at_idx" ON "account_busy_times" USING btree ("account_id","starts_at");
--> statement-breakpoint
CREATE INDEX "profiles_account_id_idx" ON "profiles" USING btree ("account_id");
--> statement-breakpoint
CREATE INDEX "quote_events_org_id_quote_id_at_idx" ON "quote_events" USING btree ("org_id","quote_id","at");
--> statement-breakpoint
CREATE INDEX "quote_items_org_id_quote_id_sort_order_idx" ON "quote_items" USING btree ("org_id","quote_id","sort_order");
--> statement-breakpoint
CREATE INDEX "quotes_org_id_status_created_at_idx" ON "quotes" USING btree ("org_id","status","created_at" DESC NULLS LAST);
--> statement-breakpoint
CREATE INDEX "job_media_org_id_job_id_idx" ON "job_media" USING btree ("org_id","job_id");
--> statement-breakpoint
CREATE INDEX "job_time_entries_org_id_job_id_started_at_idx" ON "job_time_entries" USING btree ("org_id","job_id","started_at");
--> statement-breakpoint
CREATE INDEX "service_reminders_org_id_due_on_idx" ON "service_reminders" USING btree ("org_id","due_on");
--> statement-breakpoint
CREATE INDEX "expenses_org_id_spent_on_idx" ON "expenses" USING btree ("org_id","spent_on");
--> statement-breakpoint
CREATE UNIQUE INDEX "payment_attempts_invoice_id_open_key" ON "payment_attempts" USING btree ("invoice_id") WHERE "payment_attempts"."status" in ('created', 'processing');
--> statement-breakpoint
CREATE INDEX "payment_attempts_org_id_invoice_id_idx" ON "payment_attempts" USING btree ("org_id","invoice_id");
--> statement-breakpoint
CREATE INDEX "payment_ledger_org_id_invoice_id_idx" ON "payment_ledger" USING btree ("org_id","invoice_id");
--> statement-breakpoint
CREATE INDEX "reconciliation_issues_org_id_raised_at_idx" ON "reconciliation_issues" USING btree ("org_id","raised_at");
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
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "account_busy_times"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "expenses"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "job_media"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "job_time_entries"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "job_types"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "org_subscriptions"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "payment_attempts"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "payment_provider_accounts"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "profiles"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "purchases"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "quote_items"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "quotes"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "reconciliation_issues"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "service_reminders"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
-- ADR-0011 D8: cover existing tables, including the SQL-managed Better Auth tables.
DROP TRIGGER IF EXISTS set_updated_at ON "account";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "account"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "customers";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "customers"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "earnings_summaries";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "earnings_summaries"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "fcm_tokens";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "fcm_tokens"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "geocoded_addresses";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "geocoded_addresses"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "invoices";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "invoices"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "jobs";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "jobs"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "marketplace_bookings";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "marketplace_bookings"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "org_versions";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "org_versions"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "organisations";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "organisations"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "reviews";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "reviews"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "session";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "session"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "trade_documents";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "trade_documents"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "tradie_subscriptions";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "tradie_subscriptions"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "tradies";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "tradies"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "usage_counters";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "usage_counters"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "user";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "user"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "verification";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "verification"
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS set_updated_at ON "voice_agent_configs";
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "voice_agent_configs"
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
CREATE TRIGGER reject_append_only_change BEFORE UPDATE OR DELETE ON "payment_ledger"
FOR EACH ROW EXECUTE FUNCTION reject_append_only_change();
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON "audit_log", "payment_ledger" FROM PUBLIC;
