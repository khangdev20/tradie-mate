CREATE TABLE "identity_backfill_progress" (
	"version" text NOT NULL,
	"phase" text NOT NULL,
	"cursor" text[],
	"processed" bigint DEFAULT 0 NOT NULL,
	"completed" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "identity_backfill_progress_pk" PRIMARY KEY("version","phase")
);
--> statement-breakpoint
-- ADR-0011 D4: large tables get this index outside Drizzle's transaction.
DO $$
BEGIN
  IF to_regclass('public.organisations_personal_owner_key') IS NULL THEN
    IF (SELECT count(*) FROM (SELECT 1 FROM public.organisations LIMIT 1000000) AS threshold) >= 1000000 THEN
      RAISE EXCEPTION 'Apply drizzle/post/0009_c1_identity_backfill_indexes.sql outside a transaction first';
    END IF;
    CREATE UNIQUE INDEX organisations_personal_owner_key
      ON public.organisations (owner_id) WHERE kind = 'personal';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_index
    WHERE indexrelid = 'public.organisations_personal_owner_key'::regclass
      AND indrelid = 'public.organisations'::regclass
      AND indisvalid AND indisunique
      AND pg_get_indexdef(indexrelid, 1, false) = 'owner_id'
      AND indnkeyatts = 1
      AND pg_get_expr(indpred, indrelid) = '(kind = ''personal''::organisation_kind)'
  ) THEN
    RAISE EXCEPTION 'The personal organisation index is invalid or has an unexpected definition';
  END IF;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.identity_backfill_progress
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE FUNCTION public.c1_identity_label(label text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT
AS $$
  SELECT CASE WHEN btrim(label) = '' OR strpos(label, '@') > 0 OR btrim(label) ~ '^[+0-9 ().-]+$'
    THEN NULL ELSE btrim(label) END;
$$;
--> statement-breakpoint
CREATE FUNCTION public.c1_profile_display_name(first_name text, last_name text) RETURNS text
LANGUAGE sql STABLE
AS $$
  SELECT coalesce(nullif(concat_ws(' ', public.c1_identity_label(first_name), public.c1_identity_label(last_name)), ''), 'Tradie');
$$;
--> statement-breakpoint
CREATE FUNCTION public.ensure_personal_org_and_owner_profile(p_account_id uuid)
RETURNS TABLE (org_id uuid, profile_id uuid)
LANGUAGE plpgsql SET search_path = pg_catalog, public
AS $$
DECLARE
  account public.tradies%ROWTYPE;
  personal_id uuid;
  display_label text;
BEGIN
  SELECT * INTO STRICT account FROM public.tradies WHERE id = p_account_id;
  display_label := public.c1_profile_display_name(account.first_name, account.last_name);

  INSERT INTO public.organisations (owner_id, name, kind)
  VALUES (account.id, coalesce(public.c1_identity_label(account.business_name), nullif(display_label, 'Tradie'), 'Personal workspace'), 'personal')
  ON CONFLICT (owner_id) WHERE kind = 'personal' DO NOTHING;

  SELECT o.id INTO STRICT personal_id FROM public.organisations AS o
  WHERE o.owner_id = account.id AND o.kind = 'personal';

  INSERT INTO public.profiles AS p (org_id, account_id, role, display_name, status)
  VALUES (personal_id, account.id, 'owner', display_label, 'active')
  ON CONFLICT ON CONSTRAINT profiles_org_id_account_id_key DO NOTHING;

  RETURN QUERY SELECT personal_id, p.id
  FROM public.profiles AS p WHERE p.org_id = personal_id AND p.account_id = account.id;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION public.c1_provision_new_tradie() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public
AS $$
BEGIN
  PERFORM public.ensure_personal_org_and_owner_profile(NEW.id);
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER c1_provision_new_tradie AFTER INSERT ON public.tradies
FOR EACH ROW EXECUTE FUNCTION public.c1_provision_new_tradie();
--> statement-breakpoint
CREATE FUNCTION public.c1_legacy_profile_role(p_owner_id uuid, p_account_id uuid, p_role public.team_role)
RETURNS public.profile_role
LANGUAGE sql IMMUTABLE
AS $$
  SELECT (CASE
    WHEN p_account_id = p_owner_id THEN 'owner'
    WHEN p_role = 'ADMIN' THEN 'manager'
    WHEN p_role = 'MEMBER' THEN 'tradie'
  END)::public.profile_role;
$$;
--> statement-breakpoint
CREATE FUNCTION public.c1_sync_legacy_profile(p_org_id uuid, p_account_id uuid, p_live boolean, p_reactivate boolean)
RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, public
AS $$
DECLARE
  owner uuid;
  target_role public.profile_role;
BEGIN
  -- All mirror and scan writes serialize by org. Re-read the membership only
  -- after taking this lock, so a cursor page cannot resurrect stale access.
  SELECT owner_id INTO owner FROM public.organisations
  WHERE id = p_org_id AND kind IS DISTINCT FROM 'personal'
  FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  target_role := public.c1_legacy_profile_role(owner, p_account_id, (
    SELECT role FROM public.tradie_group_members
    WHERE group_id = p_org_id AND tradie_id = p_account_id
  ));
  IF target_role IS NULL THEN
    IF p_live THEN
      UPDATE public.profiles SET status = 'removed', removed_at = statement_timestamp()
      WHERE org_id = p_org_id AND account_id = p_account_id AND status != 'removed';
    END IF;
    RETURN;
  END IF;

  INSERT INTO public.profiles AS p (org_id, account_id, role, display_name, status)
  SELECT p_org_id, t.id, target_role, public.c1_profile_display_name(t.first_name, t.last_name), 'active'
  FROM public.tradies AS t WHERE t.id = p_account_id
  ON CONFLICT (org_id, account_id) DO UPDATE SET role = EXCLUDED.role, status = 'active', removed_at = NULL
  WHERE p_live AND (p_reactivate OR p.status = 'active')
    AND (p.role IS DISTINCT FROM EXCLUDED.role OR p.status != 'active' OR p.removed_at IS NOT NULL);
END;
$$;
--> statement-breakpoint
CREATE FUNCTION public.c1_mirror_legacy_membership() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public
AS $$
DECLARE
  target record;
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.c1_sync_legacy_profile(NEW.group_id, NEW.tradie_id, true, true);
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.c1_sync_legacy_profile(OLD.group_id, OLD.tradie_id, true, false);
  ELSIF (OLD.group_id, OLD.tradie_id) = (NEW.group_id, NEW.tradie_id) THEN
    PERFORM public.c1_sync_legacy_profile(NEW.group_id, NEW.tradie_id, true, false);
  ELSE
    FOR target IN
      SELECT * FROM (VALUES (OLD.group_id, OLD.tradie_id, false), (NEW.group_id, NEW.tradie_id, true))
        AS targets (org_id, account_id, reactivate) ORDER BY org_id, account_id
    LOOP
      PERFORM public.c1_sync_legacy_profile(target.org_id, target.account_id, true, target.reactivate);
    END LOOP;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER c1_mirror_legacy_membership
AFTER INSERT OR UPDATE OF group_id, tradie_id, role OR DELETE ON public.tradie_group_members
FOR EACH ROW EXECUTE FUNCTION public.c1_mirror_legacy_membership();
--> statement-breakpoint
CREATE FUNCTION public.c1_mirror_legacy_owner() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.owner_id = NEW.owner_id THEN RETURN NEW; END IF;
    PERFORM public.c1_sync_legacy_profile(NEW.id, OLD.owner_id, true, false);
  END IF;
  IF NEW.kind IS DISTINCT FROM 'personal' THEN
    PERFORM public.c1_sync_legacy_profile(NEW.id, NEW.owner_id, true, true);
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER c1_mirror_legacy_owner AFTER INSERT OR UPDATE OF owner_id ON public.organisations
FOR EACH ROW EXECUTE FUNCTION public.c1_mirror_legacy_owner();
