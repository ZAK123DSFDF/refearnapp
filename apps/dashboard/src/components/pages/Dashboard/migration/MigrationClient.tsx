"use client"

import React, { useMemo, useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  Check,
  ExternalLink,
  Globe,
  KeyRound,
  ShieldCheck,
} from "lucide-react"
import { Alert } from "@/components/arc/alert/alert"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { Checkbox } from "@/components/arc/checkbox/checkbox"
import { CopyButton } from "@/components/arc/copy-button/copy-button"
import { Input } from "@/components/arc/input/input"
import { Select } from "@/components/arc/select/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/arc/tabs/tabs"
import { useAppMutation } from "@/hooks/useAppMutation"
import {
  previewMigration,
  runMigration,
} from "@/app/(organization)/organization/[orgId]/dashboard/migration/action"
import type {
  MigrationDomainContext,
  MigrationImportOptions,
  MigrationPreview,
  MigrationProvider,
  MigrationResult,
} from "@/lib/types/migration"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

interface Props {
  orgId: string
  domainContext: MigrationDomainContext
}

const PROVIDERS: Array<{
  id: MigrationProvider
  name: string
  description: string
  available: boolean
  apiKeyHelp: string
}> = [
  {
    id: "rewardful",
    name: "Rewardful",
    description:
      "Import campaigns, affiliates, referral links (?via=), coupons, leads, commissions, and paid payouts.",
    available: true,
    apiKeyHelp: "Rewardful Dashboard → Settings → API → API Secret",
  },
  {
    id: "tolt",
    name: "Tolt",
    description:
      "Import partners, links, clicks, promo codes (with real discounts), customers, commissions, and paid payouts.",
    available: true,
    apiKeyHelp: "Tolt Dashboard → Settings → API Keys → Copy API Key",
  },
  {
    id: "firstpromoter",
    name: "FirstPromoter",
    description:
      "Import promoters, tracking links (?fpr=), promo codes, referrals, cash commissions, and completed payouts.",
    available: true,
    apiKeyHelp:
      "FirstPromoter Dashboard → Settings → Integrations → API Key & Account ID",
  },
]

function CodeSnippet({
  title,
  code,
}: {
  title: string
  code: string
}) {
  return (
    <div className={styles.codeShell}>
      <div className={styles.codeHead}>
        <span className={styles.formSectionTitle}>{title}</span>
        <CopyButton value={code} label="Copy" />
      </div>
      <pre className={styles.codePre}>{code}</pre>
    </div>
  )
}

export function MigrationClient({ orgId, domainContext }: Props) {
  const [activeTab, setActiveTab] = useState<"migrate" | "domain">("migrate")
  const [provider, setProvider] = useState<MigrationProvider>("rewardful")
  const [apiKey, setApiKey] = useState("")
  const [accountId, setAccountId] = useState("")
  const [preview, setPreview] = useState<MigrationPreview | null>(null)
  const [result, setResult] = useState<MigrationResult | null>(null)

  const [options, setOptions] = useState<MigrationImportOptions>({
    campaignExternalId: undefined,
    applyCampaignSettings: true,
    importVisitorsAsClicks: true,
    importCoupons: true,
    importReferrals: true,
    importCommissions: true,
    importPaidPayouts: true,
    updateExistingAffiliates: false,
  })

  const selectedProvider = useMemo(
    () => PROVIDERS.find((p) => p.id === provider) ?? PROVIDERS[0],
    [provider]
  )
  const needsAccountId = provider === "firstpromoter"
  const credentialsReady =
    Boolean(apiKey.trim()) && (!needsAccountId || Boolean(accountId.trim()))

  const previewMutation = useAppMutation(previewMigration, {
    onSuccess: (res) => {
      if (res.ok) {
        setPreview(res.data)
        setResult(null)
        const defaultCampaign =
          res.data.campaigns.find((c) => c.isDefault) || res.data.campaigns[0]
        setOptions((prev) => ({
          ...prev,
          campaignExternalId: defaultCampaign?.externalId,
        }))
      }
    },
  })

  const importMutation = useAppMutation(runMigration, {
    onSuccess: (res) => {
      if (res.ok) {
        setResult(res.data)
        setApiKey("")
        setAccountId("")
      }
    },
  })

  const handlePreview = (e: React.FormEvent) => {
    e.preventDefault()
    if (!credentialsReady) return
    previewMutation.mutate({
      orgId,
      provider,
      apiKey: apiKey.trim(),
      ...(needsAccountId ? { accountId: accountId.trim() } : {}),
    })
  }

  const handleRunMigration = () => {
    if (!credentialsReady || !preview) return
    importMutation.mutate({
      orgId,
      provider,
      apiKey: apiKey.trim(),
      ...(needsAccountId ? { accountId: accountId.trim() } : {}),
      options,
    })
  }

  const scriptSnippet = `<script src="${domainContext.trackingScriptUrl}" async></script>`

  const signupSnippet = `import { initRefearnapp, trackSignup } from "./refearnapp";

initRefearnapp("${domainContext.trackingWorkerBaseUrl}");

// Call right after a user signs up in your app:
await trackSignup(user.email);`

  const oldScriptHint =
    provider === "tolt"
      ? "cdn.tolt.io/tolt.js"
      : provider === "firstpromoter"
        ? "cdn.firstpromoter.com/fpr.js"
        : "r.wdfl.co/rw.js"

  const oldSignupHint =
    provider === "tolt"
      ? "tolt.signup(email)"
      : provider === "firstpromoter"
        ? "fpr('referral', { email })"
        : "rewardful('convert', ...)"

  const refParamHint =
    provider === "tolt"
      ? "?ref=... / ?via=..."
      : provider === "firstpromoter"
        ? "?fpr=..."
        : "?via=..."

  const affiliateNoticeTemplate = `Hi there,

We've moved our affiliate program to a new dashboard! Your account, referral link, and referral history have been transferred over.

To access your new dashboard, please sign up using the exact same email address you used before:
${domainContext.affiliatePortalUrl}

Your existing referral link (${refParamHint}) continues to work without any changes.

Thanks for being a partner!
— ${domainContext.orgName}`

  const isBusy = previewMutation.isPending || importMutation.isPending

  return (
    <div className={orgStyles.pageStack}>
      <header className={orgStyles.headerRow}>
        <div className={orgStyles.headerCopy}>
          <h1 className={orgStyles.pageTitle}>Migration</h1>
          <p className={orgStyles.pageSubtitle}>
            One-click import from Rewardful, Tolt, or FirstPromoter with guided
            domain and tracking cutover instructions.
          </p>
        </div>
      </header>

      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as "migrate" | "domain")}
      >
        <TabsList>
          <TabsTrigger value="migrate">1. Import data</TabsTrigger>
          <TabsTrigger value="domain">2. Domain &amp; tracking setup</TabsTrigger>
        </TabsList>

        <TabsContent value="migrate" style={{ paddingTop: "var(--space-5)" }}>
          <div className={orgStyles.pageStack}>
            <div className={styles.threeCol}>
              {PROVIDERS.map((item) => {
                const isSelected = provider === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!item.available || isBusy}
                    aria-pressed={isSelected}
                    onClick={() => {
                      setProvider(item.id)
                      setPreview(null)
                      setResult(null)
                    }}
                    className={styles.migrationProviderBtn}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <span style={{ fontWeight: 500 }}>{item.name}</span>
                      {item.available ? (
                        <Badge tone="success" size="sm">
                          Ready
                        </Badge>
                      ) : (
                        <Badge tone="neutral" size="sm">
                          Soon
                        </Badge>
                      )}
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: "var(--text-xs)",
                        lineHeight: "var(--leading-body)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {item.description}
                    </p>
                  </button>
                )
              })}
            </div>

            <section className={orgStyles.card}>
              <div className={orgStyles.cardHeaderCopy}>
                <h2
                  className={orgStyles.cardTitle}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <KeyRound size={17} strokeWidth={1.75} aria-hidden="true" />
                  Connect {selectedProvider.name}
                </h2>
                <p className={orgStyles.cardMeta}>
                  {selectedProvider.apiKeyHelp}
                </p>
              </div>

              <form
                onSubmit={handlePreview}
                style={{ display: "grid", gap: "var(--space-4)" }}
              >
                {needsAccountId ? (
                  <>
                    <div className={styles.twoCol}>
                      <Input
                        id="migration-api-key"
                        label={`${selectedProvider.name} API key`}
                        type="password"
                        autoComplete="off"
                        placeholder="Paste your API key..."
                        value={apiKey}
                        onChange={(e) => {
                          setApiKey(e.target.value)
                          if (preview) setPreview(null)
                        }}
                        disabled={isBusy}
                      />
                      <Input
                        id="migration-account-id"
                        label="FirstPromoter account ID"
                        type="text"
                        autoComplete="off"
                        placeholder="e.g. 123456 or acc_123456"
                        value={accountId}
                        onChange={(e) => {
                          setAccountId(e.target.value)
                          if (preview) setPreview(null)
                        }}
                        disabled={isBusy}
                      />
                    </div>

                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "var(--space-3)",
                      }}
                    >
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "flex-start",
                          gap: 8,
                          fontSize: "var(--text-xs)",
                          color: "var(--text-muted)",
                          maxWidth: "60ch",
                        }}
                      >
                        <ShieldCheck
                          size={15}
                          strokeWidth={1.75}
                          style={{
                            color: "var(--success)",
                            flex: "none",
                            marginTop: 1,
                          }}
                          aria-hidden="true"
                        />
                        <span>
                          Your API key and Account ID are only used in memory to
                          fetch your data and are never saved to our database.
                        </span>
                      </div>
                      <Button
                        type="submit"
                        variant="primary"
                        loading={previewMutation.isPending}
                        disabled={!credentialsReady || isBusy}
                      >
                        {previewMutation.isPending ? (
                          "Fetching"
                        ) : (
                          <>
                            Connect &amp; preview
                            <ArrowRight
                              size={15}
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          </>
                        )}
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className={styles.twoCol}>
                      <Input
                        id="migration-api-key"
                        label={`${selectedProvider.name} API secret`}
                        type="password"
                        autoComplete="off"
                        placeholder="Paste your API secret key..."
                        value={apiKey}
                        onChange={(e) => {
                          setApiKey(e.target.value)
                          if (preview) setPreview(null)
                        }}
                        disabled={isBusy}
                      />
                      <div
                        style={{
                          display: "flex",
                          alignItems: "flex-end",
                        }}
                      >
                        <Button
                          type="submit"
                          variant="primary"
                          loading={previewMutation.isPending}
                          disabled={!credentialsReady || isBusy}
                        >
                          {previewMutation.isPending ? (
                            "Fetching"
                          ) : (
                            <>
                              Connect &amp; preview
                              <ArrowRight
                                size={15}
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                            </>
                          )}
                        </Button>
                      </div>
                    </div>

                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "flex-start",
                        gap: 8,
                        fontSize: "var(--text-xs)",
                        color: "var(--text-muted)",
                      }}
                    >
                      <ShieldCheck
                        size={15}
                        strokeWidth={1.75}
                        style={{
                          color: "var(--success)",
                          flex: "none",
                          marginTop: 1,
                        }}
                        aria-hidden="true"
                      />
                      <span>
                        Your API key is only used in memory to fetch your data
                        and is never saved to our database.
                      </span>
                    </div>
                  </>
                )}
              </form>
            </section>

            {preview && !result && (
              <section className={orgStyles.card}>
                <div className={orgStyles.cardHeaderCopy}>
                  <h2 className={orgStyles.cardTitle}>
                    Preview {selectedProvider.name} import
                  </h2>
                  <p className={orgStyles.cardMeta}>
                    Review what was found and choose what to import. Re-running a
                    migration safely skips duplicates.
                  </p>
                </div>

                <div className={styles.statGrid}>
                  {[
                    { label: "Campaigns", value: preview.counts.campaigns },
                    { label: "Affiliates", value: preview.counts.affiliates },
                    { label: "Links", value: preview.counts.links },
                    { label: "Coupons", value: preview.counts.coupons },
                    {
                      label: "Leads & conversions",
                      value: preview.counts.referrals,
                    },
                    { label: "Commissions", value: preview.counts.commissions },
                    {
                      label: "Paid payouts",
                      value: preview.counts.paidPayouts,
                    },
                    {
                      label: "Total visitors",
                      value: preview.counts.totalVisitors,
                    },
                  ].map((stat) => (
                    <div key={stat.label} className={styles.statBox}>
                      <span className={styles.statNumber}>
                        {stat.value.toLocaleString()}
                      </span>
                      <span className={styles.statCaption}>{stat.label}</span>
                    </div>
                  ))}
                </div>

                {preview.campaigns.length > 0 && (
                  <div style={{ maxWidth: 460 }}>
                    <Select
                      label="Source campaign settings"
                      placeholder="Select a campaign"
                      value={options.campaignExternalId || ""}
                      onValueChange={(value) =>
                        setOptions((prev) => ({
                          ...prev,
                          campaignExternalId: value,
                        }))
                      }
                      options={preview.campaigns.map((c) => ({
                        value: c.externalId,
                        label: `${c.name} (${c.commissionValue}${
                          c.commissionType === "PERCENTAGE"
                            ? "%"
                            : ` ${c.currency}`
                        }, ${c.cookieLifetimeValue}d cookie${
                          c.isDefault ? " — Default" : ""
                        })`,
                      }))}
                    />
                  </div>
                )}

                <div className={styles.twoCol}>
                  {(
                    [
                      {
                        key: "applyCampaignSettings",
                        label:
                          "Apply selected campaign settings to this organization",
                      },
                      {
                        key: "importVisitorsAsClicks",
                        label: "Import historical visitor counts as clicks",
                      },
                      {
                        key: "importCoupons",
                        label: "Import affiliate coupons / promo codes",
                      },
                      {
                        key: "importReferrals",
                        label: "Import referrals (leads & conversions)",
                      },
                      {
                        key: "importCommissions",
                        label: "Import commissions & invoices",
                      },
                      {
                        key: "importPaidPayouts",
                        label: "Import historical paid payouts (read-only)",
                      },
                      {
                        key: "updateExistingAffiliates",
                        label:
                          "Update existing affiliates if email already exists",
                      },
                    ] as const
                  ).map((item) => (
                    <div key={item.key} className={styles.providerCard}>
                      <Checkbox
                        label={item.label}
                        checked={options[item.key]}
                        onCheckedChange={(checked) =>
                          setOptions((prev) => ({
                            ...prev,
                            [item.key]: Boolean(checked),
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>

                {preview.warnings.length > 0 && (
                  <Alert tone="warning" title="Notes before importing">
                    <ul
                      style={{
                        margin: "4px 0 0",
                        paddingLeft: 18,
                        display: "grid",
                        gap: 4,
                      }}
                    >
                      {preview.warnings.slice(0, 6).map((w, idx) => (
                        <li key={idx}>{w.message}</li>
                      ))}
                      {preview.warnings.length > 6 && (
                        <li>
                          And {preview.warnings.length - 6} more note(s).
                        </li>
                      )}
                    </ul>
                  </Alert>
                )}

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "flex-end",
                    gap: "var(--space-3)",
                  }}
                >
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setPreview(null)}
                    disabled={importMutation.isPending}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    loading={importMutation.isPending}
                    onClick={handleRunMigration}
                    disabled={importMutation.isPending || !credentialsReady}
                  >
                    {importMutation.isPending ? (
                      "Migrating"
                    ) : (
                      <>
                        <Check size={15} strokeWidth={1.75} aria-hidden="true" />
                        Start one-click migration
                      </>
                    )}
                  </Button>
                </div>
              </section>
            )}

            {result && (
              <section className={orgStyles.card}>
                <div className={orgStyles.cardHeaderCopy}>
                  <h2 className={orgStyles.cardTitle}>
                    Migration completed
                  </h2>
                  <p className={orgStyles.cardMeta}>
                    Your API key has been cleared from memory. Follow the Domain
                    &amp; tracking setup step next to finish switching over.
                  </p>
                </div>

                <Alert tone="success" title="Import finished">
                  {result.stats.affiliatesCreated} affiliates created,{" "}
                  {result.stats.commissionsCreated} commissions imported, and{" "}
                  {result.stats.payoutsCreated} paid payouts imported.
                </Alert>

                <div className={styles.statGrid}>
                  <div className={styles.statBox}>
                    <span className={styles.statNumber}>
                      {result.stats.affiliatesCreated}
                    </span>
                    <span className={styles.statCaption}>
                      Affiliates created ({result.stats.affiliatesSkipped}{" "}
                      skipped)
                    </span>
                  </div>
                  <div className={styles.statBox}>
                    <span className={styles.statNumber}>
                      {result.stats.linksCreated + result.stats.linksReused}
                    </span>
                    <span className={styles.statCaption}>
                      Links ready ({result.stats.linksSyncedToRedis} synced to
                      edge)
                    </span>
                  </div>
                  <div className={styles.statBox}>
                    <span className={styles.statNumber}>
                      {result.stats.commissionsCreated}
                    </span>
                    <span className={styles.statCaption}>
                      Commissions ({result.stats.commissionsSkipped} skipped)
                    </span>
                  </div>
                  <div className={styles.statBox}>
                    <span className={styles.statNumber}>
                      {result.stats.payoutsCreated}
                    </span>
                    <span className={styles.statCaption}>
                      Paid payouts imported
                    </span>
                  </div>
                </div>

                {result.warnings.length > 0 && (
                  <Alert
                    tone="warning"
                    title={`Migration notes (${result.warnings.length})`}
                  >
                    <ul
                      style={{
                        margin: "4px 0 0",
                        paddingLeft: 18,
                        display: "grid",
                        gap: 4,
                        maxHeight: 160,
                        overflowY: "auto",
                      }}
                    >
                      {result.warnings.map((w, idx) => (
                        <li key={idx}>{w.message}</li>
                      ))}
                    </ul>
                  </Alert>
                )}

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "var(--space-3)",
                  }}
                >
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => setActiveTab("domain")}
                  >
                    Continue to Domain &amp; tracking setup
                    <ArrowRight
                      size={15}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </Button>
                  <Link
                    href={`/organization/${orgId}/dashboard/affiliates`}
                    className={styles.linkButton}
                  >
                    View migrated affiliates
                  </Link>
                </div>
              </section>
            )}
          </div>
        </TabsContent>

        <TabsContent value="domain" style={{ paddingTop: "var(--space-5)" }}>
          <div className={orgStyles.pageStack}>
            <section className={orgStyles.card}>
              <div className={orgStyles.cardHeaderCopy}>
                <h2
                  className={orgStyles.cardTitle}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <Globe size={17} strokeWidth={1.75} aria-hidden="true" />
                  Step 1: Connect your affiliate domain
                </h2>
                <p className={orgStyles.cardMeta}>
                  Point your custom domain (e.g.{" "}
                  <code>
                    affiliates.
                    {domainContext.websiteUrl
                      .replace(/^https?:\/\//, "")
                      .split("/")[0]}
                  </code>
                  ) to RefearnApp, then remove the old platform&apos;s DNS
                  record.
                </p>
              </div>

              {domainContext.domains.length > 0 ? (
                <div className={styles.dividedList}>
                  {domainContext.domains.map((d) => (
                    <div key={d.id} className={styles.dividedRow}>
                      <span className={styles.monoText}>
                        {d.domainName}
                        {d.isPrimary && (
                          <Badge
                            tone="info"
                            size="sm"
                            style={{ marginLeft: 8 }}
                          >
                            Primary
                          </Badge>
                        )}
                      </span>
                      <Badge
                        tone={d.isVerified ? "success" : "warning"}
                        size="sm"
                      >
                        {d.dnsStatus}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p
                  style={{
                    margin: 0,
                    fontSize: "var(--text-sm)",
                    color: "var(--text-secondary)",
                  }}
                >
                  No domain connected yet. Add one in{" "}
                  <strong>Manage domains</strong> first.
                </p>
              )}

              <div className={styles.twoCol}>
                <div className={styles.previewBox}>
                  <span className={styles.formSectionTitle}>
                    For a subdomain (recommended)
                  </span>
                  <span className={styles.monoText}>
                    <b>Type:</b> CNAME
                  </span>
                  <span className={styles.monoText}>
                    <b>Name:</b> affiliates (or your subdomain)
                  </span>
                  <span className={styles.monoText}>
                    <b>Value:</b>{" "}
                    {domainContext.isSelfHosted
                      ? domainContext.cnameTarget
                      : "cname.vercel-dns.com"}
                  </span>
                </div>

                <div className={styles.previewBox}>
                  <span className={styles.formSectionTitle}>
                    For a root / apex domain
                  </span>
                  <span className={styles.monoText}>
                    <b>Type:</b> A
                  </span>
                  <span className={styles.monoText}>
                    <b>Name:</b> @
                  </span>
                  <span className={styles.monoText}>
                    <b>Value:</b>{" "}
                    {domainContext.isSelfHosted
                      ? domainContext.vpsIp
                      : "216.198.79.1"}
                  </span>
                </div>
              </div>

              {domainContext.isSelfHosted && (
                <p className={styles.formSectionDesc}>
                  If using Cloudflare DNS, set Proxy status to{" "}
                  <strong>DNS only (grey cloud)</strong> until SSL is issued.
                </p>
              )}

              <div>
                <Link
                  href={`/organization/${orgId}/dashboard/manageDomains`}
                  className={styles.linkButton}
                >
                  Open Manage domains
                  <ExternalLink
                    size={14}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </Link>
              </div>
            </section>

            <section className={orgStyles.card}>
              <div className={orgStyles.cardHeaderCopy}>
                <h2 className={orgStyles.cardTitle}>
                  Step 2: Swap your website tracking script
                </h2>
                <p className={orgStyles.cardMeta}>
                  Remove the old {selectedProvider.name} script tag (
                  <code>{oldScriptHint}</code>) from your website{" "}
                  <code>&lt;head&gt;</code> and paste this RefearnApp snippet.
                </p>
              </div>
              <CodeSnippet
                title="RefearnApp tracking script"
                code={scriptSnippet}
              />
              <p className={styles.formSectionDesc}>
                Existing affiliate links using <code>?via=&lt;token&gt;</code>,{" "}
                <code>?ref=</code>, <code>?aff=</code>, or <code>?fpr=</code>{" "}
                are automatically recognized.
              </p>
            </section>

            <section className={orgStyles.card}>
              <div className={orgStyles.cardHeaderCopy}>
                <h2 className={orgStyles.cardTitle}>
                  Step 3: Replace signup attribution call
                </h2>
                <p className={orgStyles.cardMeta}>
                  Replace <code>{oldSignupHint}</code> with{" "}
                  <code>trackSignup(email)</code> right after a user signs up so
                  their referral is attributed to the affiliate.
                </p>
              </div>
              <CodeSnippet
                title="RefearnApp trackSignup() snippet"
                code={signupSnippet}
              />
            </section>

            <section className={orgStyles.card}>
              <div className={orgStyles.cardHeaderCopy}>
                <h2 className={orgStyles.cardTitle}>
                  Step 4: Connect payment provider &amp; notify affiliates
                </h2>
                <p className={orgStyles.cardMeta}>
                  Make sure Stripe, Paddle, or Polar is connected so future
                  renewals and sales track automatically. Then email migrated
                  affiliates so they can claim their password.
                </p>
              </div>
              <div>
                <Link
                  href={`/organization/${orgId}/dashboard/integration`}
                  className={styles.linkButton}
                >
                  Open integrations
                  <ExternalLink
                    size={14}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </Link>
              </div>
              <CodeSnippet
                title="Affiliate migration announcement template"
                code={affiliateNoticeTemplate}
              />
            </section>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
