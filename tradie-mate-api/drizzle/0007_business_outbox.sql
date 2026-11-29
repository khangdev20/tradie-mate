-- ADR-0007: Outbox đồng bộ một chiều core -> business + version theo org.
-- Event được ghi cùng transaction với thay đổi dữ liệu; worker gửi webhook ký HMAC.

DO $$ BEGIN
	CREATE TYPE "outbox_status" AS ENUM ('pending', 'sent', 'failed');
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"type" varchar(80) NOT NULL,
	"version" integer NOT NULL,
	"payload" jsonb NOT NULL,
	"status" "outbox_status" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "outbox_dispatch_idx" ON "outbox" ("status","next_attempt_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "outbox_org_version_type_idx" ON "outbox" ("org_id","version","type");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "org_versions" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
