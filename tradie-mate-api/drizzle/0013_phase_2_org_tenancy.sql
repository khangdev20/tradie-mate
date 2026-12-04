ALTER TABLE public.organisations ADD COLUMN storefront_epoch integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "invoice_sequence" RENAME COLUMN "tradie_id" TO "org_id";--> statement-breakpoint
ALTER TABLE "invoices" DROP CONSTRAINT "invoices_tradie_seq_unique";--> statement-breakpoint
ALTER TABLE "invoice_sequence" DROP CONSTRAINT "invoice_sequence_tradie_id_tradies_id_fk";
--> statement-breakpoint
-- Resolve legacy records only to an unambiguous C1 org or an existing parent.
UPDATE customers c SET org_id = coalesce(
  (SELECT CASE WHEN count(DISTINCT j.org_id) = 1 THEN (array_agg(DISTINCT j.org_id))[1] END
    FROM jobs j WHERE j.customer_id = c.id AND j.org_id IS NOT NULL),
  (SELECT o.id FROM organisations o WHERE o.owner_id = c.tradie_id AND o.kind = 'personal')
) WHERE c.org_id IS NULL;
--> statement-breakpoint
UPDATE jobs j SET org_id = coalesce(
  (SELECT c.org_id FROM customers c WHERE c.id = j.customer_id),
  (SELECT o.id FROM organisations o WHERE o.owner_id = j.tradie_id AND o.kind = 'personal')
) WHERE j.org_id IS NULL;
--> statement-breakpoint
UPDATE invoices i SET org_id = coalesce(
  (SELECT j.org_id FROM jobs j WHERE j.id = i.job_id),
  (SELECT c.org_id FROM customers c WHERE c.id = i.customer_id),
  (SELECT o.id FROM organisations o WHERE o.owner_id = i.tradie_id AND o.kind = 'personal')
) WHERE i.org_id IS NULL;
--> statement-breakpoint
UPDATE payment_events e SET org_id = i.org_id FROM invoices i WHERE i.id = e.invoice_id AND e.org_id IS NULL;
--> statement-breakpoint
UPDATE payouts p SET org_id = coalesce(
  (SELECT a.org_id FROM payment_provider_accounts a WHERE a.provider = 'stripe' AND a.external_account_id = p.stripe_account_id),
  (SELECT o.id FROM organisations o WHERE o.owner_id = p.tradie_id AND o.kind = 'personal')
) WHERE p.org_id IS NULL;
--> statement-breakpoint
DO $$
DECLARE offending uuid;
BEGIN
  SELECT i.id INTO offending FROM invoices i
    LEFT JOIN jobs j ON j.id = i.job_id LEFT JOIN customers c ON c.id = i.customer_id
    WHERE i.org_id IS NULL OR (j.id IS NOT NULL AND j.org_id IS DISTINCT FROM i.org_id)
      OR (c.id IS NOT NULL AND c.org_id IS DISTINCT FROM i.org_id) LIMIT 1;
  IF offending IS NOT NULL THEN RAISE EXCEPTION 'Conflicting invoice org for %', offending; END IF;
  SELECT j.id INTO offending FROM jobs j LEFT JOIN customers c ON c.id = j.customer_id
    WHERE j.org_id IS NULL OR (c.id IS NOT NULL AND c.org_id IS DISTINCT FROM j.org_id) LIMIT 1;
  IF offending IS NOT NULL THEN RAISE EXCEPTION 'Conflicting job org for %', offending; END IF;
  SELECT e.id INTO offending FROM payment_events e JOIN invoices i ON i.id = e.invoice_id
    WHERE e.org_id IS DISTINCT FROM i.org_id LIMIT 1;
  IF offending IS NOT NULL THEN RAISE EXCEPTION 'Conflicting payment event org for %', offending; END IF;
  SELECT p.id INTO offending FROM payouts p LEFT JOIN payment_provider_accounts a
    ON a.provider = 'stripe' AND a.external_account_id = p.stripe_account_id
    WHERE p.org_id IS NULL OR (a.id IS NOT NULL AND p.org_id IS DISTINCT FROM a.org_id) LIMIT 1;
  IF offending IS NOT NULL THEN RAISE EXCEPTION 'Conflicting payout org for %', offending; END IF;
  SELECT c.id INTO offending FROM customers c WHERE c.org_id IS NULL LIMIT 1;
  IF offending IS NOT NULL THEN RAISE EXCEPTION 'Unresolved customer org for %', offending; END IF;
  SELECT min(i.id::text)::uuid INTO offending FROM invoices i GROUP BY i.org_id, i.sequence_number HAVING count(*) > 1 LIMIT 1;
  IF offending IS NOT NULL THEN RAISE EXCEPTION 'Conflicting invoice number near %', offending; END IF;
END $$;
--> statement-breakpoint
-- Group counter staging and the rewrite in one statement so the temporary
-- rows stay on the same connection throughout the conversion.
DO $$
BEGIN
  CREATE TEMP TABLE phase2_invoice_counters ON COMMIT DROP AS
  WITH mapped AS (
    SELECT coalesce(
      (SELECT CASE WHEN count(DISTINCT i.org_id) = 1 THEN (array_agg(DISTINCT i.org_id))[1] END
        FROM invoices i WHERE i.tradie_id = s.org_id),
      (SELECT o.id FROM organisations o WHERE o.owner_id = s.org_id AND o.kind = 'personal')
    ) AS org_id, s.counter
    FROM invoice_sequence s
  )
  SELECT org_id, max(counter)::int AS counter
  FROM (SELECT org_id, counter FROM mapped UNION ALL SELECT org_id, sequence_number FROM invoices) counters
  GROUP BY org_id;

  IF EXISTS (SELECT 1 FROM phase2_invoice_counters WHERE org_id IS NULL) THEN
    RAISE EXCEPTION 'Unresolved invoice sequence organisation';
  END IF;

  DELETE FROM invoice_sequence;
  INSERT INTO invoice_sequence (org_id, counter) SELECT org_id, counter FROM phase2_invoice_counters;
END $$;
--> statement-breakpoint
ALTER TABLE "customers" ALTER COLUMN "org_id" SET NOT NULL; -- allow: ADR-0041
--> statement-breakpoint
ALTER TABLE "jobs" ALTER COLUMN "org_id" SET NOT NULL; -- allow: ADR-0041
--> statement-breakpoint
ALTER TABLE "invoices" ALTER COLUMN "org_id" SET NOT NULL; -- allow: ADR-0041
--> statement-breakpoint
ALTER TABLE "payment_events" ALTER COLUMN "org_id" SET NOT NULL; -- allow: ADR-0041
--> statement-breakpoint
ALTER TABLE "payouts" ALTER COLUMN "org_id" SET NOT NULL; -- allow: ADR-0041
--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "enquiry_id" uuid;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "public_phone" text;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "public_address" text;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "show_public_abn" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "outbox" ADD COLUMN "lease_id" uuid;--> statement-breakpoint
ALTER TABLE "outbox" ADD COLUMN "lease_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "invoice_sequence" ADD CONSTRAINT "invoice_sequence_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_org_enquiry_key" UNIQUE("org_id","enquiry_id");--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_org_seq_unique" UNIQUE("org_id","sequence_number");
--> statement-breakpoint
ALTER TABLE payment_events ADD CONSTRAINT payment_events_org_invoice_fk
  FOREIGN KEY (org_id, invoice_id) REFERENCES invoices (org_id, id);
--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS app_private;
--> statement-breakpoint
DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['tm_core_runtime','tm_core_worker','tm_core_dispatch','tm_core_lookup','tm_core_lifecycle'] LOOP
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOBYPASSRLS', role_name);
    END IF;
  END LOOP;
  EXECUTE format('GRANT tm_core_lookup, tm_core_lifecycle TO %I', current_user);
END $$;
--> statement-breakpoint
GRANT tm_core_dispatch TO tm_core_worker;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public, app_private TO tm_core_runtime, tm_core_worker, tm_core_dispatch, tm_core_lookup, tm_core_lifecycle;
--> statement-breakpoint
GRANT CREATE ON SCHEMA app_private TO tm_core_lookup, tm_core_lifecycle;
--> statement-breakpoint
CREATE FUNCTION app_private.org_context() RETURNS uuid LANGUAGE sql STABLE
SET search_path = pg_catalog AS $$
  SELECT nullif(current_setting('app.current_org_id', true), '')::uuid
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_private.org_context() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_private.org_context() TO tm_core_runtime, tm_core_worker, tm_core_dispatch, tm_core_lookup, tm_core_lifecycle;
--> statement-breakpoint
DO $$
DECLARE name text;
DECLARE table_owner text;
BEGIN
  FOREACH name IN ARRAY ARRAY[
    'customers','jobs','invoices','invoice_sequence','payment_events','payouts','payment_attempts',
    'payment_ledger','payment_provider_accounts','invoice_revisions','idempotency_keys','audit_log',
    'job_media','job_time_entries','job_types','service_reminders','quotes','quote_items','quote_events',
    'expenses','reconciliation_issues','org_subscriptions','purchases','profile_document_shares','reviews',
    'outbox','org_versions'
  ] LOOP
    SELECT pg_get_userbyid(relowner) INTO table_owner FROM pg_class WHERE oid = format('public.%I',name)::regclass;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', name);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', name);
    EXECUTE format('CREATE POLICY tenant_access ON public.%I TO tm_core_runtime, tm_core_worker USING
      (org_id = app_private.org_context()) WITH CHECK (org_id = app_private.org_context())', name);
    EXECUTE format('CREATE POLICY migration_access ON public.%I TO %I USING (true) WITH CHECK (true)', name, table_owner);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO tm_core_runtime, tm_core_worker', name);
  END LOOP;
  FOREACH name IN ARRAY ARRAY['invoice_items','tracking_sessions'] LOOP
    SELECT pg_get_userbyid(relowner) INTO table_owner FROM pg_class WHERE oid = format('public.%I',name)::regclass;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', name);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', name);
    EXECUTE format('CREATE POLICY migration_access ON public.%I TO %I USING (true) WITH CHECK (true)', name, table_owner);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO tm_core_runtime, tm_core_worker', name);
  END LOOP;
END $$;
--> statement-breakpoint
CREATE POLICY invoice_items_parent_org ON invoice_items TO tm_core_runtime, tm_core_worker
  USING (EXISTS (SELECT FROM invoices i WHERE i.id = invoice_items.invoice_id AND i.org_id = app_private.org_context()))
  WITH CHECK (EXISTS (SELECT FROM invoices i WHERE i.id = invoice_items.invoice_id AND i.org_id = app_private.org_context()));
--> statement-breakpoint
CREATE POLICY tracking_parent_org ON tracking_sessions TO tm_core_runtime, tm_core_worker
  USING (EXISTS (SELECT FROM jobs j WHERE j.id = tracking_sessions.job_id AND j.org_id = app_private.org_context()))
  WITH CHECK (EXISTS (SELECT FROM jobs j WHERE j.id = tracking_sessions.job_id AND j.org_id = app_private.org_context()));
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log, payment_ledger, outbox FROM tm_core_runtime, tm_core_worker;
--> statement-breakpoint
-- Account bootstrap and shared Core resources have explicit non-tenant grants.
GRANT SELECT, INSERT, UPDATE, DELETE ON "user", "session", account, verification, tradies,
  tradie_auth_methods, onboarding_events, organisations, profiles, tradie_group_members, group_invitations,
  tradie_subscriptions, entitlement_overrides, usage_counters, notifications, fcm_tokens, trade_documents,
  licence_automation_runs, xero_connections, raw_webhooks, call_logs, analytics_events, parts_library_items,
  earnings_summaries, enterprise_clients, enterprise_jobs, voice_agent_configs, location_events, location_pings,
  geocoded_addresses, route_cache, account_busy_times TO tm_core_runtime, tm_core_worker;
--> statement-breakpoint
GRANT SELECT ON subscription_plans, plan_entitlements TO tm_core_runtime, tm_core_worker;
--> statement-breakpoint
GRANT SELECT, UPDATE (status, lease_id, lease_until, attempts, sent_at, next_attempt_at, last_error) ON outbox TO tm_core_dispatch;
--> statement-breakpoint
CREATE POLICY dispatcher_select ON outbox FOR SELECT TO tm_core_dispatch USING (true);
--> statement-breakpoint
CREATE POLICY dispatcher_update ON outbox FOR UPDATE TO tm_core_dispatch USING (true) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT (id, org_id, tradie_id, tracking_token, tracking_token_expires_at) ON jobs TO tm_core_lookup;
--> statement-breakpoint
GRANT SELECT (id, org_id, external_account_id, provider) ON payment_provider_accounts TO tm_core_lookup;
--> statement-breakpoint
GRANT SELECT (id, org_id, tradie_id) ON invoices TO tm_core_lookup;
--> statement-breakpoint
GRANT SELECT ON org_versions TO tm_core_lookup;
--> statement-breakpoint
CREATE POLICY lookup_tracking ON jobs FOR SELECT TO tm_core_lookup USING (true);
--> statement-breakpoint
CREATE POLICY lookup_invoice ON invoices FOR SELECT TO tm_core_lookup USING (true);
--> statement-breakpoint
CREATE POLICY lookup_account ON payment_provider_accounts FOR SELECT TO tm_core_lookup USING (true);
--> statement-breakpoint
CREATE POLICY lookup_versions ON org_versions FOR SELECT TO tm_core_lookup USING (true);
--> statement-breakpoint
CREATE FUNCTION app_private.tracking_org(token text, expected_job uuid DEFAULT NULL) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT j.org_id FROM public.jobs j WHERE j.tracking_token = token
    AND (expected_job IS NULL OR j.id = expected_job)
$$;
--> statement-breakpoint
ALTER FUNCTION app_private.tracking_org(text,uuid) OWNER TO tm_core_lookup;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_private.tracking_org(text,uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_private.tracking_org(text,uuid) TO tm_core_runtime, tm_core_worker;
--> statement-breakpoint
CREATE FUNCTION app_private.stripe_account_org(account text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT p.org_id FROM public.payment_provider_accounts p WHERE p.provider = 'stripe' AND p.external_account_id = account
$$;
--> statement-breakpoint
ALTER FUNCTION app_private.stripe_account_org(text) OWNER TO tm_core_lookup;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_private.stripe_account_org(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_private.stripe_account_org(text) TO tm_core_runtime, tm_core_worker;
--> statement-breakpoint
CREATE FUNCTION app_private.invoice_actor_org(invoice uuid, actor uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT i.org_id FROM public.invoices i WHERE i.id = invoice AND i.tradie_id = actor
$$;
--> statement-breakpoint
ALTER FUNCTION app_private.invoice_actor_org(uuid,uuid) OWNER TO tm_core_lookup;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_private.invoice_actor_org(uuid,uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_private.invoice_actor_org(uuid,uuid) TO tm_core_worker;
--> statement-breakpoint
CREATE FUNCTION app_private.org_directory(after_id uuid, take integer)
RETURNS TABLE (id uuid, version integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT o.id, coalesce(v.version,0) FROM public.organisations o
    JOIN public.tradies t ON t.id = o.owner_id
    LEFT JOIN public.org_versions v ON v.org_id = o.id
    WHERE o.is_active AND t.is_active AND (after_id IS NULL OR o.id > after_id)
    ORDER BY o.id LIMIT least(greatest(take,1),101)
$$;
--> statement-breakpoint
GRANT SELECT (id, owner_id, is_active) ON organisations TO tm_core_lookup;
--> statement-breakpoint
GRANT SELECT (id, is_active) ON tradies TO tm_core_lookup;
--> statement-breakpoint
ALTER FUNCTION app_private.org_directory(uuid,integer) OWNER TO tm_core_lookup;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_private.org_directory(uuid,integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_private.org_directory(uuid,integer) TO tm_core_runtime;
--> statement-breakpoint
GRANT SELECT (tradie_id, rating, body, created_at, is_public) ON reviews TO tm_core_lookup;
GRANT SELECT (public_profile_slug, public_profile_enabled) ON tradies TO tm_core_lookup;
CREATE POLICY public_review_lookup ON reviews FOR SELECT TO tm_core_lookup USING (is_public);
CREATE FUNCTION app_private.public_reviews(slug text)
RETURNS TABLE(rating integer, comment text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT r.rating, r.body, r.created_at FROM public.reviews r
  JOIN public.tradies t ON t.id = r.tradie_id
  WHERE t.public_profile_slug = slug AND t.public_profile_enabled AND t.is_active AND r.is_public
  ORDER BY r.created_at DESC LIMIT 20
$$;
ALTER FUNCTION app_private.public_reviews(text) OWNER TO tm_core_lookup;
REVOKE ALL ON FUNCTION app_private.public_reviews(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_private.public_reviews(text) TO tm_core_runtime;
REVOKE CREATE ON SCHEMA app_private FROM tm_core_lookup;
--> statement-breakpoint
GRANT SELECT, UPDATE (storefront_epoch) ON organisations TO tm_core_lifecycle;
--> statement-breakpoint
GRANT SELECT (id, is_active) ON tradies TO tm_core_lifecycle;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON org_versions TO tm_core_lifecycle;
--> statement-breakpoint
GRANT INSERT ON outbox TO tm_core_lifecycle;
--> statement-breakpoint
CREATE POLICY lifecycle_versions ON org_versions TO tm_core_lifecycle USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY lifecycle_outbox ON outbox FOR INSERT TO tm_core_lifecycle WITH CHECK (true);
--> statement-breakpoint
CREATE FUNCTION app_private.emit_org_lifecycle(org uuid, active_override boolean DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE entry public.organisations%ROWTYPE;
DECLARE active boolean;
DECLARE next_version integer;
DECLARE event_id uuid := gen_random_uuid();
DECLARE event_type text;
BEGIN
  SELECT * INTO STRICT entry FROM public.organisations WHERE id = org;
  SELECT entry.is_active AND coalesce(active_override, t.is_active)
    INTO active FROM public.tradies t WHERE t.id = entry.owner_id;
  IF NOT active THEN
    UPDATE public.organisations SET storefront_epoch = storefront_epoch + 1 WHERE id = org
      RETURNING storefront_epoch INTO entry.storefront_epoch;
  END IF;
  INSERT INTO public.org_versions (org_id, version) VALUES (org, 1)
    ON CONFLICT (org_id) DO UPDATE SET version = public.org_versions.version + 1, updated_at = now()
    RETURNING version INTO next_version;
  event_type := CASE WHEN active THEN 'organization.updated' ELSE 'organization.suspended' END;
  INSERT INTO public.outbox (id, org_id, type, version, payload)
  VALUES (event_id, org, event_type, next_version, jsonb_build_object(
    'id', event_id, 'orgId', org, 'type', event_type, 'version', next_version,
    'occurredAt', to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'active', active, 'publicationEpoch', entry.storefront_epoch, 'profile', jsonb_build_object('name', entry.name, 'phone', entry.public_phone,
      'address', entry.public_address, 'abn', CASE WHEN entry.show_public_abn THEN entry.abn END)));
END $$;
--> statement-breakpoint
ALTER FUNCTION app_private.emit_org_lifecycle(uuid,boolean) OWNER TO tm_core_lifecycle;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_private.emit_org_lifecycle(uuid,boolean) FROM PUBLIC;
--> statement-breakpoint
CREATE FUNCTION app_private.org_lifecycle_trigger() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE org uuid;
BEGIN
  IF TG_TABLE_NAME = 'organisations' THEN
    PERFORM app_private.emit_org_lifecycle(NEW.id);
  ELSE
    FOR org IN SELECT id FROM public.organisations WHERE owner_id = NEW.id ORDER BY id LOOP
      PERFORM app_private.emit_org_lifecycle(org, NEW.is_active);
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
ALTER FUNCTION app_private.org_lifecycle_trigger() OWNER TO tm_core_lifecycle;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_private.org_lifecycle_trigger() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER org_lifecycle AFTER UPDATE OF name, public_phone, public_address, abn, show_public_abn, is_active, owner_id ON organisations
FOR EACH ROW WHEN ((OLD.name, OLD.public_phone, OLD.public_address, OLD.abn, OLD.show_public_abn, OLD.is_active, OLD.owner_id)
  IS DISTINCT FROM (NEW.name, NEW.public_phone, NEW.public_address, NEW.abn, NEW.show_public_abn, NEW.is_active, NEW.owner_id))
EXECUTE FUNCTION app_private.org_lifecycle_trigger();
--> statement-breakpoint
CREATE TRIGGER owner_lifecycle AFTER UPDATE OF is_active ON tradies
FOR EACH ROW WHEN (OLD.is_active IS DISTINCT FROM NEW.is_active)
EXECUTE FUNCTION app_private.org_lifecycle_trigger();
--> statement-breakpoint
REVOKE CREATE ON SCHEMA app_private FROM tm_core_lifecycle;
