ALTER TABLE "payout_reference" ADD COLUMN "provider" text;--> statement-breakpoint
ALTER TABLE "payout_reference" ADD COLUMN "expected_amount" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "payout_reference" ADD COLUMN "currency" text;