-- ADR-0046 [NEON-APPLIED]: forward fix for in-place edits that must not rewrite 0013/0014.
-- Baseline: 0013 hash cb2261e1… (permanent phase2_invoice_counters staging) and
-- 0014 hash a01e995d… (af2a1ed: GRANT CREATE ON SCHEMA app_private TO tm_core_lookup).
--
-- Old 0013 created a permanent public.phase2_invoice_counters table across drizzle
-- breakpoints, then DELETE/INSERT into invoice_sequence, then DROP TABLE. If a run
-- stopped early the staging table can remain.
--
-- Data safety: never DELETE invoice_sequence and never lower an existing counter.
-- Upsert leftover staging rows with GREATEST(existing, staged) so invoice numbers
-- already issued after a partial 0013 cannot be reused, and unfinished staging still
-- installs missing org counters. Then drop the leftover table.
--> statement-breakpoint
DO $$
BEGIN
  IF to_regclass('public.phase2_invoice_counters') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.phase2_invoice_counters WHERE org_id IS NULL) THEN
      RAISE EXCEPTION 'Unresolved invoice sequence organisation in leftover phase2_invoice_counters';
    END IF;
    INSERT INTO public.invoice_sequence (org_id, counter)
    SELECT org_id, counter
    FROM public.phase2_invoice_counters
    ON CONFLICT (org_id) DO UPDATE
      SET counter = GREATEST(public.invoice_sequence.counter, EXCLUDED.counter);
    DROP TABLE public.phase2_invoice_counters; -- allow: ADR-0046
  END IF;
END $$;
--> statement-breakpoint
DROP TABLE IF EXISTS public.phase2_invoice_counters; -- allow: ADR-0046
--> statement-breakpoint
-- Neon 0014 is already a01e995d (includes af2a1ed). For databases that still have the
-- 3d8a823 0014 body (GRANT CREATE TO CURRENT_USER), ensure resolve_api_key is owned by
-- tm_core_lookup. No-op when the owner is already correct.
DO $$
BEGIN
  IF to_regprocedure('app_private.resolve_api_key(text)') IS NOT NULL THEN
    EXECUTE 'ALTER FUNCTION app_private.resolve_api_key(text) OWNER TO tm_core_lookup';
  END IF;
END $$;
