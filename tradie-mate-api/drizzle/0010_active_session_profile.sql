ALTER TABLE public."session" ADD COLUMN active_profile_id uuid;
--> statement-breakpoint
ALTER TABLE public.tradies ADD COLUMN last_active_profile_id uuid;
--> statement-breakpoint
ALTER TABLE public."session" ADD CONSTRAINT session_active_profile_id_profiles_id_fk
  FOREIGN KEY (active_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL NOT VALID;
--> statement-breakpoint
ALTER TABLE public.tradies ADD CONSTRAINT tradies_last_active_profile_id_profiles_id_fk
  FOREIGN KEY (last_active_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL NOT VALID;
--> statement-breakpoint
-- D4: the post-migration script builds any deferred index concurrently.
DO $$
BEGIN
  IF (SELECT count(*) FROM (SELECT 1 FROM public."session" LIMIT 1000000) AS sample) < 1000000 THEN
    CREATE INDEX session_active_profile_idx ON public."session" (active_profile_id) WHERE active_profile_id IS NOT NULL;
  END IF;
  IF (SELECT count(*) FROM (SELECT 1 FROM public.tradies LIMIT 1000000) AS sample) < 1000000 THEN
    CREATE INDEX tradies_last_active_profile_idx ON public.tradies (last_active_profile_id) WHERE last_active_profile_id IS NOT NULL;
  END IF;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION public.provision_tradie_for_auth_user() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  display_name text := public.c1_identity_label(NEW.name);
  verified_phone text := CASE WHEN NEW.phone_number_verified THEN NEW.phone_number END;
  real_email text := CASE WHEN lower(NEW.email) NOT LIKE '%@phone.tradiemate.local' THEN NEW.email END;
BEGIN
  -- C1's tradies trigger provisions the personal org/profile in this transaction.
  INSERT INTO public.tradies (
    auth_user_id, first_name, last_name, trade_type, phone, email, email_verified_at, onboarding_status
  ) VALUES (
    NEW.id::uuid,
    coalesce(substring(display_name FROM '^\S+'), 'New'),
    coalesce(nullif(regexp_replace(display_name, '^\S+\s*', ''), ''), 'Tradie'),
    'OTHER', verified_phone, real_email,
    CASE WHEN NEW.email_verified AND real_email IS NOT NULL THEN statement_timestamp() END,
    CASE WHEN verified_phone IS NOT NULL THEN 'PHONE_VERIFIED' ELSE 'PHONE_PENDING' END
  )
  ON CONFLICT (auth_user_id) DO NOTHING;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER provision_tradie_for_auth_user
  AFTER INSERT ON public."user"
  FOR EACH ROW EXECUTE FUNCTION public.provision_tradie_for_auth_user();
--> statement-breakpoint
CREATE FUNCTION public.initialize_session_profile() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  account public.tradies%ROWTYPE;
BEGIN
  -- Ignore any supplied value. Legacy identities with no account can enter onboarding.
  NEW.active_profile_id := NULL;
  IF NEW.user_id !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN RETURN NEW; END IF;

  SELECT * INTO account FROM public.tradies WHERE auth_user_id = NEW.user_id::uuid FOR SHARE;
  IF NOT FOUND OR NOT account.is_active THEN RETURN NEW; END IF;

  SELECT p.id INTO NEW.active_profile_id
  FROM public.profiles AS p JOIN public.organisations AS o ON o.id = p.org_id
  WHERE p.account_id = account.id AND p.status = 'active' AND o.is_active
    AND (p.id = account.last_active_profile_id OR (o.kind = 'personal' AND o.owner_id = account.id AND p.role = 'owner'))
  ORDER BY (p.id IS DISTINCT FROM account.last_active_profile_id), p.id
  LIMIT 1;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER initialize_session_profile
  BEFORE INSERT ON public."session"
  FOR EACH ROW EXECUTE FUNCTION public.initialize_session_profile();
