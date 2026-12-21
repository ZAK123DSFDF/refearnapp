DROP INDEX IF EXISTS "organization_paddle_account_org_id_created_at_idx";--> statement-breakpoint
ALTER TABLE "organization_paddle_account" DROP CONSTRAINT IF EXISTS "organization_paddle_account_pkey";--> statement-breakpoint
ALTER TABLE "organization_paddle_account" ADD PRIMARY KEY ("org_id");--> statement-breakpoint
ALTER TABLE "organization_paddle_account" ALTER COLUMN "webhook_public_key" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "organization_paddle_account" ADD COLUMN "webhook_endpoint_id" text;--> statement-breakpoint
ALTER TABLE "organization_paddle_account" ADD COLUMN "encrypted_api_key" text;--> statement-breakpoint
ALTER TABLE "organization_paddle_account" ADD COLUMN "encrypted_webhook_secret" text;