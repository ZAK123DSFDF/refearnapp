CREATE TABLE IF NOT EXISTS "payout_batch" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" text NOT NULL,
	"provider" text NOT NULL,
	"total_amount" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"item_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payout_record" ADD COLUMN "batch_id" uuid;--> statement-breakpoint
ALTER TABLE "payout_record" ADD COLUMN "paid_invoice_snapshot" jsonb;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "payout_batch" ADD CONSTRAINT "payout_batch_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payout_batch_org_id_created_at_idx" ON "payout_batch" USING btree ("org_id","created_at");--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "payout_record" ADD CONSTRAINT "payout_record_batch_id_payout_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."payout_batch"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payout_record_batch_id_idx" ON "payout_record" USING btree ("batch_id");