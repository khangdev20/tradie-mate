-- Run with psql in autocommit after migration 0010.
CREATE INDEX CONCURRENTLY IF NOT EXISTS session_active_profile_idx
  ON public."session" (active_profile_id) WHERE active_profile_id IS NOT NULL;
CREATE INDEX CONCURRENTLY IF NOT EXISTS tradies_last_active_profile_idx
  ON public.tradies (last_active_profile_id) WHERE last_active_profile_id IS NOT NULL;

DO $$
BEGIN
  IF (SELECT count(*) FROM pg_index
      WHERE indexrelid IN ('public.session_active_profile_idx'::regclass, 'public.tradies_last_active_profile_idx'::regclass)
        AND indisvalid AND indisready) <> 2 THEN
    RAISE EXCEPTION 'An active-profile index is invalid. Repair it before enabling profile-required resolution.';
  END IF;
END;
$$;

ALTER TABLE public."session" VALIDATE CONSTRAINT session_active_profile_id_profiles_id_fk;
ALTER TABLE public.tradies VALIDATE CONSTRAINT tradies_last_active_profile_id_profiles_id_fk;
