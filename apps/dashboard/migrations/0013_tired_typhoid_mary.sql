CREATE TABLE IF NOT EXISTS "organization_polar_account" (
	"org_id" text PRIMARY KEY NOT NULL,
	"polar_organization_id" text NOT NULL,
	"webhook_endpoint_id" text NOT NULL,
	"encrypted_access_token" text NOT NULL,
	"encrypted_webhook_secret" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "organization_polar_account" ADD CONSTRAINT "organization_polar_account_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "polar_org_unique_idx" ON "organization_polar_account" USING btree ("polar_organization_id");