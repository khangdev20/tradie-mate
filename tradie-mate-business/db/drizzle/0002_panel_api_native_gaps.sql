-- ADR-0035: schema gaps needed by Native Panel API routes (spec §9 items 1 and 6).
-- Adds enquiry kind (booking vs quote) and a fixed closed_reason check.

CREATE TYPE "public"."enquiry_kind" AS ENUM('booking', 'quote');
--> statement-breakpoint
ALTER TABLE "enquiries" ADD COLUMN "kind" "enquiry_kind" DEFAULT 'quote' NOT NULL;
--> statement-breakpoint
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_closed_reason_check"
  CHECK ("closed_reason" is null or "closed_reason" in ('no_reply', 'spam', 'lost', 'not_interested', 'duplicate', 'other'));
