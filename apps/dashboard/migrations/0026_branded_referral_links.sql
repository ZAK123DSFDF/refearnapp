ALTER TABLE "organization" ADD COLUMN "branded_links_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "branded_link_prefix" text DEFAULT 'go' NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "branded_link_previous_prefixes" text[] DEFAULT ARRAY[]::text[] NOT NULL;