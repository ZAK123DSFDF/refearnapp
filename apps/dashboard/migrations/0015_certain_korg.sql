CREATE TABLE IF NOT EXISTS "processed_webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" text NOT NULL,
	"event_id" text NOT NULL,
	"claimed_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "processed_webhook_events_provider_event_uidx" ON "processed_webhook_events" USING btree ("provider","event_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "processed_webhook_events_claimed_at_idx" ON "processed_webhook_events" USING btree ("claimed_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "affiliate_invoice_stripe_transaction_uidx" ON "affiliate_invoice" USING btree ("transaction_id") WHERE "affiliate_invoice"."payment_provider" = 'stripe';