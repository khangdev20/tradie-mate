ALTER TABLE "jobs" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "api_keys" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "key_prefix" varchar(24) NOT NULL,
  "key_hash" text NOT NULL,
  "key_type" varchar(16) NOT NULL,
  "scopes" text[] DEFAULT '{}'::text[] NOT NULL,
  "revoked_at" timestamp with time zone,
  "last_used_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "api_keys_org_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE cascade,
  CONSTRAINT "api_keys_key_hash_unique" UNIQUE("key_hash"),
  CONSTRAINT "api_keys_key_prefix_unique" UNIQUE("key_prefix"),
  CONSTRAINT "api_keys_type_check" CHECK ("key_type" IN ('publishable', 'secret'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "api_keys_org_idx" ON "api_keys" ("org_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "webhook_endpoints" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL,
  "url" text NOT NULL,
  "secret" text NOT NULL,
  "subscribed_events" text[] DEFAULT '{}'::text[] NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "webhook_endpoints_org_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE cascade,
  CONSTRAINT "webhook_endpoints_org_id_id_key" UNIQUE("org_id","id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "webhook_endpoints_org_idx" ON "webhook_endpoints" ("org_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "webhook_deliveries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL,
  "endpoint_id" uuid NOT NULL,
  "event_id" uuid NOT NULL,
  "event_type" varchar(80) NOT NULL,
  "payload" jsonb NOT NULL,
  "status" varchar(16) DEFAULT 'pending' NOT NULL,
  "attempt_count" integer DEFAULT 0 NOT NULL,
  "next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_error" text,
  "response_status" integer,
  "lease_id" uuid,
  "lease_until" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "delivered_at" timestamp with time zone,
  CONSTRAINT "webhook_deliveries_org_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE cascade,
  CONSTRAINT "webhook_deliveries_endpoint_fk" FOREIGN KEY ("org_id","endpoint_id") REFERENCES "public"."webhook_endpoints"("org_id","id") ON DELETE cascade,
  CONSTRAINT "webhook_deliveries_idempotent" UNIQUE("org_id","endpoint_id","event_id"),
  CONSTRAINT "webhook_deliveries_status_check" CHECK ("status" IN ('pending', 'delivered', 'failed'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "webhook_deliveries_dispatch_idx" ON "webhook_deliveries" ("status","next_attempt_at");
--> statement-breakpoint
DO $$
DECLARE name text;
DECLARE table_owner text;
BEGIN
  FOREACH name IN ARRAY ARRAY['api_keys','webhook_endpoints','webhook_deliveries'] LOOP
    SELECT pg_get_userbyid(relowner) INTO table_owner FROM pg_class WHERE oid = format('public.%I',name)::regclass;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', name);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', name);
    EXECUTE format('DROP POLICY IF EXISTS tenant_access ON public.%I', name);
    EXECUTE format('DROP POLICY IF EXISTS migration_access ON public.%I', name);
    EXECUTE format('CREATE POLICY tenant_access ON public.%I TO tm_core_runtime, tm_core_worker USING
      (org_id = app_private.org_context()) WITH CHECK (org_id = app_private.org_context())', name);
    EXECUTE format('CREATE POLICY migration_access ON public.%I TO %I USING (true) WITH CHECK (true)', name, table_owner);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO tm_core_runtime, tm_core_worker', name);
  END LOOP;
END $$;
--> statement-breakpoint
GRANT CREATE ON SCHEMA app_private TO tm_core_lookup;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_private.resolve_api_key(hash text)
RETURNS TABLE (
  id uuid,
  org_id uuid,
  key_type text,
  scopes text[],
  revoked_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT k.id, k.org_id, k.key_type::text, k.scopes, k.revoked_at
  FROM public.api_keys k
  WHERE k.key_hash = hash
  LIMIT 1
$$;
--> statement-breakpoint
ALTER FUNCTION app_private.resolve_api_key(text) OWNER TO tm_core_lookup;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_private.resolve_api_key(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_private.resolve_api_key(text) TO tm_core_runtime, tm_core_worker;
--> statement-breakpoint
GRANT SELECT ON api_keys TO tm_core_lookup;
--> statement-breakpoint
DROP POLICY IF EXISTS lookup_api_keys ON api_keys;
--> statement-breakpoint
CREATE POLICY lookup_api_keys ON api_keys FOR SELECT TO tm_core_lookup USING (true);
--> statement-breakpoint
REVOKE CREATE ON SCHEMA app_private FROM tm_core_lookup;
--> statement-breakpoint
GRANT SELECT, UPDATE (status, lease_id, lease_until, attempt_count, next_attempt_at, last_error, response_status, delivered_at)
  ON webhook_deliveries TO tm_core_dispatch;
--> statement-breakpoint
GRANT SELECT ON webhook_endpoints TO tm_core_dispatch;
--> statement-breakpoint
DROP POLICY IF EXISTS dispatcher_select_deliveries ON webhook_deliveries;
--> statement-breakpoint
DROP POLICY IF EXISTS dispatcher_update_deliveries ON webhook_deliveries;
--> statement-breakpoint
DROP POLICY IF EXISTS dispatcher_select_endpoints ON webhook_endpoints;
--> statement-breakpoint
CREATE POLICY dispatcher_select_deliveries ON webhook_deliveries FOR SELECT TO tm_core_dispatch USING (true);
--> statement-breakpoint
CREATE POLICY dispatcher_update_deliveries ON webhook_deliveries FOR UPDATE TO tm_core_dispatch USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY dispatcher_select_endpoints ON webhook_endpoints FOR SELECT TO tm_core_dispatch USING (true);
