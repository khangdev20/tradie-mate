-- ADR-0036: website enquiry jobs use source WEBSITE (enum value only; no new table).
ALTER TYPE "public"."job_source" ADD VALUE IF NOT EXISTS 'WEBSITE';
