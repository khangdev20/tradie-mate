-- ADR-0047 Slice 2: soft-delete expenses (lists + BAS exclude deleted rows).
ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "expenses_org_id_deleted_at_idx" ON "expenses" ("org_id", "deleted_at");
