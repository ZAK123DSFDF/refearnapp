export type ChangelogCategory =
  "Feature" | "Security" | "Self-Hosted" | "Fix" | "Breaking";

export interface ChangelogSection {
  title: string;
  items: string[];
}

export interface ChangelogEntry {
  version: string;
  title: string;
  date: string; // ISO YYYY-MM-DD (adjust if needed to match exact GitHub dates)
  displayDate: string;
  isLatest?: boolean;
  summary: string;
  categories: ChangelogCategory[];
  highlights: ChangelogSection[];
  actionRequired?: string;
  preMigrationSql?: string;
  upgradeSteps?: string[];
  envVars?: { name: string; status: string; description: string }[];
}

export const GITHUB_RELEASES_URL =
  "https://github.com/ZAK123DSFDF/refearnapp/releases";

export const changelogEntries: ChangelogEntry[] = [
  {
    version: "v1.10.0",
    title: "Branded Referral Links with Prefix History",
    date: "2026-12-29",
    displayDate: "December 29, 2026",
    isLatest: true,
    summary:
      "Replace raw ?ref= query strings with clean, branded short links on your own affiliate portal domain—complete with automatic redirect history so old links in creator bios never break.",
    categories: ["Feature", "Self-Hosted"],
    highlights: [
      {
        title: "Branded Short Links",
        items: [
          "Affiliates now share clean URLs like partners.yourdomain.com/go/sarah instead of yourapp.com?ref=sarah.",
          "Works on both platform subdomains and custom domains/subdomains via server-side 302 redirects (Cache-Control: no-store) while preserving utm_* parameters and existing tracking.",
          "Direct ?ref=, ?via=, ?aff=, and ?fpr= query links keep working automatically with zero double-counting.",
        ],
      },
      {
        title: "Customizable Prefix & Redirect History",
        items: [
          "Configure your link prefix (default: /go/) in Organization Settings with live preview and strict validation against portal routes.",
          "Previous prefixes are stored automatically in branded_link_previous_prefixes—renaming /go/ to /partners/ or toggling branded links off never breaks previously shared creator links.",
          "Auto-generated reserved-route list (pnpm generate:prefixes) verified in CI so new portal routes never collide with custom prefixes.",
        ],
      },
      {
        title: "Safe Rollout Defaults",
        items: [
          "Existing organizations stay opt-in (branded_links_enabled defaults to false) so active affiliate links do not change unexpectedly.",
          "Newly created organizations default to enabled with /go/.",
        ],
      },
    ],
    actionRequired:
      "Includes a non-breaking database migration adding branded_links_enabled, branded_link_prefix, and branded_link_previous_prefixes to the organization table. No tracking worker changes required.",
    upgradeSteps: [
      "git pull origin main",
      "pnpm install",
      "pnpm db:setup",
      "Rebuild and redeploy the dashboard (Coolify Redeploy or docker compose up -d --build)",
    ],
  },
  {
    version: "v1.9.0",
    title:
      "Tremendous & PayPal Payout APIs, One-Click Migration & Grouped Payout History",
    date: "2026-12-28",
    displayDate: "December 28, 2026",
    summary:
      "Global payouts across 200+ countries via Tremendous, automated monthly payouts for both Tremendous and PayPal, grouped payout history, and one-click migration from Rewardful, Tolt, and FirstPromoter.",
    categories: ["Feature", "Breaking", "Self-Hosted"],
    highlights: [
      {
        title: "Tremendous Integration (CSV & BYO API Automation)",
        items: [
          "Added Tremendous as the recommended default payout provider with email-only onboarding (bank transfers, PayPal, Venmo, Cash App, prepaid Visa, gift cards, local wallets, and stablecoins).",
          "Exact Tremendous CSV export in org currency with configurable fee handling (sender_pays, recipient_pays, split_50_50) and auto-detecting CSV upload reconciliation.",
          "Encrypted BYO API key automation (AES-256-GCM) with Sandbox/Production detection, 1-order-per-affiliate idempotency, real-time HMAC-SHA256 webhook verification, and TremendousAutomationCard UI.",
        ],
      },
      {
        title: "PayPal Payouts API & Automated Monthly Payouts",
        items: [
          "Added PayPal REST v1 batch payout automation (PayPal-Request-Id, webhook verification, UNCLAIMED → SUCCEEDED / DENIED → FAILED) alongside existing PayPal CSV export and upload.",
          "Added POST /api/internal/auto-payouts running monthly on the 1st at 00:00 UTC via the existing tracking worker schedule—no new Cloudflare Cron Trigger required.",
          "Built-in double-pay race protection (getInFlightAffiliateIds) for affiliates connected to both Tremendous and PayPal.",
        ],
      },
      {
        title: "Multi-Provider Settings & Grouped Payout History",
        items: [
          "Choose Tremendous, PayPal, or both in organization settings while safely keeping disabled providers visible if active affiliates still have saved payout emails.",
          "Added payout_batch and payout_record tables with collapsible PayoutHistoryPanel groups, invoice snapshots, and clean status badges (Paid · Verified, Paid, Failed, Pending).",
          "Removed legacy payoneer and wise values from PAYOUT_PROVIDERS.",
        ],
      },
      {
        title: "One-Click Migration (Rewardful, Tolt & FirstPromoter)",
        items: [
          "Import campaigns, affiliates, referral tokens, clicks, coupons, referrals, commissions, and paid payouts from a new Migration tab with dry-run previews and guided DNS/tracking cutover instructions.",
          "Live adapters for Rewardful REST v1, Tolt Public API v2, and FirstPromoter Admin API v2 with idempotent re-runs and global token collision protection.",
        ],
      },
    ],
    actionRequired:
      "Includes database migrations and a tracking worker/script update. Run pnpm db:setup, pnpm build:rollup:prod, and pnpm deploy:tracker when upgrading from v1.8.0. Remove any legacy wise or payoneer rows before migrating.",
    preMigrationSql:
      "DELETE FROM affiliate_payout_method WHERE provider IN ('wise', 'payoneer');",
    upgradeSteps: [
      "git pull origin main",
      "pnpm install",
      "Run the pre-migration SQL cleanup if you have legacy wise/payoneer rows",
      "pnpm db:setup",
      "pnpm build:rollup:prod && pnpm deploy:tracker",
      "Rebuild and redeploy the dashboard",
    ],
  },
  {
    version: "v1.8.0",
    title: "Docker + Caddy Auto SSL, Real DNS Verification & Copy for LLM Docs",
    date: "2026-12-23",
    displayDate: "December 23, 2026",
    summary:
      "Deploy RefearnApp directly on any VPS with Docker Compose and Caddy for automatic Let's Encrypt SSL on customer custom domains, plus real DNS checks and improved self-hosting docs.",
    categories: ["Feature", "Self-Hosted"],
    highlights: [
      {
        title: "Docker + Caddy Self-Hosting with Automatic SSL",
        items: [
          "On-demand TLS via docker/Caddyfile with an internal domain gate (/api/internal/check-domain) that verifies active/redirect domains before issuing certificates.",
          "Hardened container networking (port 3000 internal-only, /api/internal/* blocked publicly with 403) and a lightweight /api/health endpoint.",
          "Optional built-in PostgreSQL (--profile db) and local Docker testing overrides (docker-compose.local.yml).",
        ],
      },
      {
        title: "Real Self-Hosted DNS Verification",
        items: [
          "Custom domains now start as Pending and verify real A records (NEXT_PUBLIC_VPS_IP) or CNAME records (NEXT_PUBLIC_CNAME_TARGET) with A-record fallback.",
          "Added SELF_HOSTED_SKIP_DNS_CHECK=true escape hatch for local testing, Cloudflare orange-cloud proxy, or manual Coolify setups.",
        ],
      },
      {
        title: "Docs & Proxy Improvements",
        items: [
          "Fixed proxy.ts host normalization for x-forwarded-host, ports, trailing dots, *.localhost, and x-forwarded-proto.",
          "Added full Docker + Caddy documentation and a reusable CopyForLLM split-button control (ChatGPT, Claude, Perplexity, Grok, T3 Chat, and .md download).",
        ],
      },
    ],
    actionRequired:
      "No database migrations or new npm dependencies from v1.7.0. Set NEXT_PUBLIC_VPS_IP (and optionally NEXT_PUBLIC_CNAME_TARGET), or SELF_HOSTED_SKIP_DNS_CHECK=true for proxied/manual setups.",
    envVars: [
      {
        name: "NEXT_PUBLIC_VPS_IP",
        status: "Required (apex domains)",
        description:
          "Public IPv4 address checked during A-record verification.",
      },
      {
        name: "NEXT_PUBLIC_CNAME_TARGET",
        status: "Optional",
        description:
          "Target hostname for subdomain CNAME checks (defaults to NEXT_PUBLIC_APP_DOMAIN).",
      },
      {
        name: "ACME_EMAIL",
        status: "Required (Docker + Caddy)",
        description: "Real email address registered with Let's Encrypt.",
      },
      {
        name: "SELF_HOSTED_SKIP_DNS_CHECK",
        status: "Optional",
        description: "Bypass server-side DNS verification when set to true.",
      },
    ],
    upgradeSteps: [
      "git pull origin main",
      "pnpm install",
      "pnpm db:setup",
      "Verify new environment variables in .env",
      "Rebuild and redeploy the dashboard",
    ],
  },
  {
    version: "v1.7.0",
    title:
      "One-Step Paddle Onboarding, Strict JWT Verification & Unified Webhook Config",
    date: "2026-12-21",
    displayDate: "December 21, 2026",
    summary:
      "Connect Paddle with a single API key (mirroring Polar), enforce owner-only integrations, harden session cookies with strict JWT signature verification, and unify webhook configuration.",
    categories: ["Feature", "Security"],
    highlights: [
      {
        title: "One-Step Paddle Connection",
        items: [
          "Paste a single Paddle API key to auto-create webhook destinations, encrypt credentials with AES-256-GCM (ENCRYPTION_KEY), backfill discounts as promo codes, and run live webhook health checks.",
          "Backward compatible with existing manual Paddle webhook setups until you choose to reconnect.",
        ],
      },
      {
        title: "Security & Team Permissions",
        items: [
          "Switched GetOrgAuth and getTeamAuthAction from jwt.decode to strict jwt.verify using SECRET_KEY.",
          "Restricted Paddle connect/disconnect/status to organization owners with a unified OwnerOnlyIntegrationNotice across Stripe, Paddle, and Polar.",
          "Added Paddle environment guard rejecting Sandbox keys in production and Live keys in development.",
        ],
      },
      {
        title: "Unified Webhook Base URL",
        items: [
          "Consolidated provider-specific webhook overrides into a single optional WEBHOOK_BASE_URL variable shared by Polar and Paddle.",
        ],
      },
    ],
    actionRequired:
      "Includes a database migration, requires SECRET_KEY for strict JWT verification, and requires ENCRYPTION_KEY for new Paddle connections.",
    envVars: [
      {
        name: "ENCRYPTION_KEY",
        status: "Required (Polar & Paddle)",
        description: "32-byte base64 key (openssl rand -base64 32).",
      },
      {
        name: "SECRET_KEY",
        status: "Required",
        description:
          "Used to verify organizationToken and teamToken-* cookies.",
      },
      {
        name: "WEBHOOK_BASE_URL",
        status: "Optional",
        description: "Unified HTTPS webhook base URL override for local dev.",
      },
    ],
    upgradeSteps: [
      "git pull origin main",
      "pnpm install",
      "pnpm db:setup",
      "Confirm SECRET_KEY and ENCRYPTION_KEY are set",
      "Rebuild and redeploy the dashboard",
    ],
  },
  {
    version: "v1.6.0",
    title:
      "Fraud Prevention, Risk Scoring, Payout Controls & Turnstile Bot Protection",
    date: "2026-12-18",
    displayDate: "December 18, 2026",
    summary:
      "Protect your affiliate program with automated 0–100 risk scoring on every invoice, an Approve/Reject fraud review modal, cooldown hold periods, minimum payout thresholds, and Cloudflare Turnstile signup protection.",
    categories: ["Feature", "Security"],
    highlights: [
      {
        title: "Automated Fraud Detection & Review UI",
        items: [
          "Evaluates every Stripe, Paddle, and Polar invoice with self-referral email matching (+80), Redis-backed checkout velocity (+50), and IP / IPv6 /64 matching (+40); scores >= 70 are flagged automatically.",
          "Added Fraud & Risk toggles on Affiliates and Payouts tables, plus a mobile-responsive Show Analysis modal with Approve / Reject actions.",
          "Top Affiliates analytics automatically exclude unresolved flagged commissions.",
        ],
      },
      {
        title: "Payout Controls & Bot Protection",
        items: [
          "Enabled configurable Hold Period (0–365 days, default 45) and Min Payout Threshold in organization currency.",
          "Added disposable email domain blocking and server-verified Cloudflare Turnstile on organization, team, and default-domain affiliate signups (custom domains skip Turnstile automatically).",
        ],
      },
    ],
    actionRequired:
      "Add NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY in production before deploying—email/password signups fail closed if TURNSTILE_SECRET_KEY is missing.",
    envVars: [
      {
        name: "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
        status: "Required (prod)",
        description: "Public Cloudflare Turnstile site key.",
      },
      {
        name: "TURNSTILE_SECRET_KEY",
        status: "Required (prod)",
        description: "Private Cloudflare Turnstile secret key.",
      },
    ],
    upgradeSteps: [
      "git pull origin main",
      "pnpm install",
      "pnpm deploy:tracker",
      "pnpm db:setup",
      "Add Turnstile keys and redeploy",
    ],
  },
  {
    version: "v1.5.1",
    title: "Polar Duplicate-Delivery Protection & Automated Test Suite",
    date: "2026-12-14",
    displayDate: "December 14, 2026",
    summary:
      "Added a database-level unique index preventing duplicate Polar invoices under concurrent webhook deliveries, alongside ~115 automated integration tests for Polar.",
    categories: ["Fix", "Self-Hosted"],
    highlights: [
      {
        title: "Reliability & Tests",
        items: [
          "Enforced affiliate_invoice_polar_transaction_uidx so simultaneous duplicate Polar deliveries only record one invoice.",
          "Added ~115 automated tests covering purchases, discounts, refunds, renewals, trials, upgrades, downgrades, signatures, and duplicate deliveries.",
        ],
      },
    ],
    actionRequired:
      "Redeploy the tracking worker and run pnpm db:setup to add the new unique index. If pre-existing duplicate Polar invoices exist, review and clean them before migrating.",
    upgradeSteps: [
      "git pull origin main",
      "pnpm install",
      "pnpm deploy:tracker",
      "pnpm db:setup",
      "Rebuild and redeploy the dashboard",
    ],
  },
  {
    version: "v1.5.0",
    title: "Polar Integration & Security Updates",
    date: "2026-12-12",
    displayDate: "December 12, 2026",
    summary:
      "Polar is now supported alongside Stripe and Paddle with automatic webhook management, promo code syncing, and security upgrades for Next.js and dependencies.",
    categories: ["Feature", "Security"],
    highlights: [
      {
        title: "Polar Integration",
        items: [
          "Connect Polar with an Organization Access Token—RefearnApp automatically creates/removes webhooks and encrypts tokens at rest with ENCRYPTION_KEY.",
          "Tracks one-time purchases, subscriptions, trials, renewals, upgrades, downgrades, refunds, and synced Polar discount codes.",
        ],
      },
      {
        title: "Security Upgrades",
        items: [
          "Upgraded Next.js and dependencies to patched versions addressing critical and high-severity advisories.",
          "Stripe connect/disconnect/status now requires organization admin access and uses signed 10-minute connect links.",
        ],
      },
    ],
    actionRequired:
      "Generate and configure ENCRYPTION_KEY if using Polar, and rebuild the container image so dependency security patches take effect.",
    envVars: [
      {
        name: "ENCRYPTION_KEY",
        status: "Required (Polar)",
        description:
          "Encrypts Polar access tokens and webhook secrets at rest.",
      },
    ],
    upgradeSteps: [
      "git pull origin main",
      "pnpm install",
      "pnpm deploy:tracker",
      "pnpm db:setup",
      "Add ENCRYPTION_KEY if using Polar, then rebuild and redeploy",
    ],
  },
];

export const LATEST_CHANGELOG_VERSION =
  changelogEntries[0]?.version ?? "v0.0.0";
