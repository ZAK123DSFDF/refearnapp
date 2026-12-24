CREATE TABLE IF NOT EXISTS "payout_record" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref_id" varchar(12),
	"org_id" text NOT NULL,
	"affiliate_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"verification_status" text DEFAULT 'unverified' NOT NULL,
	"external_order_id" text,
	"external_reward_id" text,
	"paid_at" timestamp,
	"verified_at" timestamp,
	"failure_reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "enabled_payout_providers" text[] DEFAULT ARRAY['tremendous']::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "tremendous_fee_mode" text DEFAULT 'sender_pays' NOT NULL;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "payout_record" ADD CONSTRAINT "payout_record_ref_id_payout_reference_ref_id_fk" FOREIGN KEY ("ref_id") REFERENCES "public"."payout_reference"("ref_id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "payout_record" ADD CONSTRAINT "payout_record_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "payout_record" ADD CONSTRAINT "payout_record_affiliate_id_affiliate_id_fk" FOREIGN KEY ("affiliate_id") REFERENCES "public"."affiliate"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payout_record_org_id_created_at_idx" ON "payout_record" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payout_record_affiliate_id_idx" ON "payout_record" USING btree ("affiliate_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payout_record_ref_id_idx" ON "payout_record" USING btree ("ref_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "payout_record_external_order_uidx" ON "payout_record" USING btree ("external_order_id") WHERE "payout_record"."external_order_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "affiliate_payout_method_aff_provider_uidx" ON "affiliate_payout_method" USING btree ("affiliate_id","provider");