-- Run separately, before migration 0009, when organisations has at least one
-- million rows. Use psql -P pager=off -v ON_ERROR_STOP=1 without -1.
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS organisations_personal_owner_key
  ON public.organisations (owner_id) WHERE kind = 'personal';
