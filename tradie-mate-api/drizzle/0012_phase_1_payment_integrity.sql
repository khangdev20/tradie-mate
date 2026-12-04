ALTER TYPE "public"."payment_ledger_kind" ADD VALUE 'bank_transfer';--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_org_customer_fk" FOREIGN KEY ("org_id","customer_id") REFERENCES "public"."customers"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_org_job_fk" FOREIGN KEY ("org_id","job_id") REFERENCES "public"."jobs"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_org_customer_fk" FOREIGN KEY ("org_id","customer_id") REFERENCES "public"."customers"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_provider_accounts_default_key" ON "payment_provider_accounts" USING btree ("org_id","provider") WHERE "payment_provider_accounts"."is_default";
