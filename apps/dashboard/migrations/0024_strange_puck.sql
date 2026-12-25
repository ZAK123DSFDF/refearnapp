CREATE TABLE IF NOT EXISTS "organization_tremendous_account" (
	"org_id" text PRIMARY KEY NOT NULL,
	"encrypted_api_key" text NOT NULL,
	"encrypted_webhook_secret" text,
	"webhook_id" text,
	"campaign_id" text,
	"funding_source_id" text DEFAULT 'balance' NOT NULL,
	"environment" text DEFAULT 'sandbox' NOT NULL,
	"auto_payout_enabled" boolean DEFAULT false NOT NULL,
	"next_payout_at" timestamp,
	"last_payout_run_at" timestamp,
	"last_payout_error" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "organization_tremendous_account" ADD CONSTRAINT "organization_tremendous_account_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "org_tremendous_auto_payout_idx" ON "organization_tremendous_account" USING btree ("auto_payout_enabled","next_payout_at");