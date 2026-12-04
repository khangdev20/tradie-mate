CREATE TABLE "organisation_snapshots" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"version" integer NOT NULL,
	"publication_epoch" integer DEFAULT 0 NOT NULL,
	"active" boolean NOT NULL,
	"profile" jsonb NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "site_versions" ADD COLUMN "lifecycle_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "desired_version_id" uuid;--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_desired_version_fk" FOREIGN KEY ("org_id","id","desired_version_id") REFERENCES "public"."site_versions"("org_id","site_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE public.site_versions ADD COLUMN publication_epoch integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS app_private;
REVOKE ALL ON SCHEMA app_private FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE
  role_name text;
  relation_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['tm_business_runtime', 'tm_business_worker', 'tm_business_lookup'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOBYPASSRLS', role_name);
    END IF;
  END LOOP;
  EXECUTE format('GRANT tm_business_lookup TO %I', current_user);

  FOREACH relation_name IN ARRAY ARRAY[
    'sites', 'site_versions', 'site_assets', 'custom_domains', 'enquiries', 'traffic_daily',
    'entitlements_cache', 'event_inbox', 'site_slugs', 'enquiry_photos', 'domain_checks',
    'traffic_events', 'org_daily_facts', 'digest_sends', 'audit_log', 'idempotency_keys',
    'organisation_snapshots'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', relation_name);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', relation_name);
    EXECUTE format('CREATE POLICY migration_access ON public.%I TO %I USING (true) WITH CHECK (true)', relation_name, current_user);
    EXECUTE format(
      'CREATE POLICY org_isolation ON public.%I TO tm_business_runtime, tm_business_worker USING (org_id = nullif(current_setting(''app.current_org_id'', true), '''')::uuid) WITH CHECK (org_id = nullif(current_setting(''app.current_org_id'', true), '''')::uuid)',
      relation_name
    );
  END LOOP;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO tm_business_runtime, tm_business_worker, tm_business_lookup;
GRANT USAGE ON SCHEMA app_private TO tm_business_runtime, tm_business_worker, tm_business_lookup;
GRANT CREATE ON SCHEMA app_private TO tm_business_lookup;
GRANT SELECT ON public.templates TO tm_business_runtime, tm_business_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sites, public.site_versions, public.site_assets,
  public.custom_domains, public.enquiries, public.traffic_daily, public.site_slugs, public.enquiry_photos,
  public.domain_checks, public.traffic_events, public.org_daily_facts, public.digest_sends, public.audit_log,
  public.idempotency_keys TO tm_business_runtime;
GRANT SELECT ON public.entitlements_cache TO tm_business_runtime;
GRANT SELECT, INSERT, UPDATE ON public.organisation_snapshots TO tm_business_runtime;
GRANT SELECT, INSERT, UPDATE ON public.sites, public.site_versions, public.event_inbox, public.entitlements_cache,
  public.organisation_snapshots TO tm_business_worker;
GRANT SELECT (org_id, id, slug, status, published_version_id, desired_version_id) ON public.sites TO tm_business_lookup;
GRANT SELECT (org_id, site_id, hostname, status) ON public.custom_domains TO tm_business_lookup;
GRANT SELECT (org_id, id, site_id, number, build_status) ON public.site_versions TO tm_business_lookup;
GRANT SELECT (org_id) ON public.organisation_snapshots, public.entitlements_cache TO tm_business_lookup;
CREATE POLICY host_lookup ON public.sites FOR SELECT TO tm_business_lookup USING (true);
CREATE POLICY host_lookup ON public.custom_domains FOR SELECT TO tm_business_lookup USING (true);
CREATE POLICY build_lookup ON public.site_versions FOR SELECT TO tm_business_lookup USING (true);
CREATE POLICY org_lookup ON public.organisation_snapshots FOR SELECT TO tm_business_lookup USING (true);
CREATE POLICY org_lookup ON public.entitlements_cache FOR SELECT TO tm_business_lookup USING (true);
--> statement-breakpoint
CREATE FUNCTION app_private.public_site(host_name text, platform_suffix text)
RETURNS TABLE(org_id uuid, site_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT match.org_id, match.id FROM (
    SELECT s.org_id, s.id, 0 AS priority
    FROM public.sites s WHERE s.slug = split_part(host_name, '.', 1)
      AND host_name = s.slug || '.' || platform_suffix AND s.status = 'live' AND s.published_version_id IS NOT NULL
    UNION ALL
    SELECT s.org_id, s.id, 1 AS priority FROM public.custom_domains d
    JOIN public.sites s ON s.org_id = d.org_id AND s.id = d.site_id
    WHERE d.hostname = host_name AND d.status <> 'removed' AND d.status = 'active'
      AND s.status = 'live' AND s.published_version_id IS NOT NULL
      AND right(host_name, length(platform_suffix) + 1) <> '.' || platform_suffix
  ) match ORDER BY match.priority LIMIT 1
$$;
CREATE FUNCTION app_private.known_orgs(cursor_id uuid)
RETURNS TABLE(org_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT known.org_id FROM (
    SELECT s.org_id FROM public.sites s
    UNION SELECT s.org_id FROM public.organisation_snapshots s
    UNION SELECT e.org_id FROM public.entitlements_cache e
  ) known WHERE cursor_id IS NULL OR known.org_id > cursor_id
  ORDER BY known.org_id LIMIT 100
$$;
CREATE FUNCTION app_private.pending_builds()
RETURNS TABLE(org_id uuid, site_id uuid, version_id uuid, version_number integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT s.org_id, s.id, v.id, v.number FROM public.sites s
  JOIN public.site_versions v ON v.org_id = s.org_id AND v.site_id = s.id AND v.id = s.desired_version_id
  WHERE v.build_status IN ('queued', 'building') ORDER BY v.id LIMIT 100
$$;
ALTER FUNCTION app_private.public_site(text, text) OWNER TO tm_business_lookup;
ALTER FUNCTION app_private.known_orgs(uuid) OWNER TO tm_business_lookup;
ALTER FUNCTION app_private.pending_builds() OWNER TO tm_business_lookup;
REVOKE ALL ON FUNCTION app_private.public_site(text, text), app_private.known_orgs(uuid),
  app_private.pending_builds() FROM PUBLIC;
REVOKE CREATE ON SCHEMA app_private FROM tm_business_lookup;
GRANT EXECUTE ON FUNCTION app_private.public_site(text, text) TO tm_business_runtime;
GRANT EXECUTE ON FUNCTION app_private.known_orgs(uuid), app_private.pending_builds() TO tm_business_worker;
