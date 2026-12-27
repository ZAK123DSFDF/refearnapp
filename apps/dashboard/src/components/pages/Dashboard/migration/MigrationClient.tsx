"use client"

import React, { useMemo, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  ShieldCheck,
} from "lucide-react"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { useAppMutation } from "@/hooks/useAppMutation"
import { useCustomToast } from "@/components/ui-custom/ShowCustomToast"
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
  onCopy,
}: {
  title: string
  code: string
  onCopy: (text: string, label: string) => void
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">
          {title}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={() => onCopy(code, title)}
        >
          <Copy className="w-3.5 h-3.5 mr-1" />
          Copy
        </Button>
      </div>
      <pre className="rounded-lg border bg-muted/50 p-3 text-xs font-mono overflow-x-auto whitespace-pre-wrap break-all">
        {code}
      </pre>
    </div>
  )
}

export function MigrationClient({ orgId, domainContext }: Props) {
  const { showCustomToast } = useCustomToast()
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
        setApiKey("") // Clear secret from client state once migrated
        setAccountId("")
      }
    },
  })

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      showCustomToast({
        type: "success",
        title: "Copied",
        description: `${label} copied to clipboard.`,
        affiliate: false,
      })
    } catch {
      showCustomToast({
        type: "error",
        title: "Copy failed",
        description: "Please copy the snippet manually.",
        affiliate: false,
      })
    }
  }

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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Migration</h1>
          <p className="text-sm text-muted-foreground">
            One-click import from Rewardful, Tolt, or FirstPromoter with guided
            domain and tracking cutover instructions.
          </p>
        </div>

        <div className="inline-flex rounded-lg border bg-muted p-1 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab("migrate")}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              activeTab === "migrate"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            1. Import Data
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("domain")}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              activeTab === "domain"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            2. Domain & Tracking Setup
          </button>
        </div>
      </div>

      {activeTab === "migrate" ? (
        <div className="space-y-6">
          {/* Provider Selection */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PROVIDERS.map((item) => {
              const isSelected = provider === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!item.available || isBusy}
                  onClick={() => {
                    setProvider(item.id)
                    setPreview(null)
                    setResult(null)
                  }}
                  className={`text-left rounded-xl border p-4 transition-all ${
                    isSelected
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "hover:border-muted-foreground/40"
                  } ${!item.available ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold">{item.name}</span>
                    {item.available ? (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300">
                        Ready
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                        Soon
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {item.description}
                  </p>
                </button>
              )
            })}
          </div>

          {/* Step 1: API Key */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <KeyRound className="w-5 h-5" />
                Connect {selectedProvider.name}
              </CardTitle>
              <CardDescription>{selectedProvider.apiKeyHelp}</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePreview} className="space-y-4">
                {needsAccountId ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label htmlFor="migration-api-key">
                          {selectedProvider.name} API Key
                        </Label>
                        <Input
                          id="migration-api-key"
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
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="migration-account-id">
                          FirstPromoter Account ID
                        </Label>
                        <Input
                          id="migration-account-id"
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
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <ShieldCheck className="w-4 h-4 text-green-600 shrink-0" />
                        <span>
                          Your API key and Account ID are only used in memory to
                          fetch your data and are never saved to our database.
                        </span>
                      </div>
                      <Button
                        type="submit"
                        disabled={!credentialsReady || isBusy}
                        className="shrink-0"
                      >
                        {previewMutation.isPending ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Fetching...
                          </>
                        ) : (
                          <>
                            Connect & Preview
                            <ArrowRight className="w-4 h-4 ml-2" />
                          </>
                        )}
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="migration-api-key">
                        {selectedProvider.name} API Secret
                      </Label>
                      <div className="flex flex-col sm:flex-row gap-3">
                        <Input
                          id="migration-api-key"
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
                        <Button
                          type="submit"
                          disabled={!credentialsReady || isBusy}
                          className="shrink-0"
                        >
                          {previewMutation.isPending ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              Fetching...
                            </>
                          ) : (
                            <>
                              Connect & Preview
                              <ArrowRight className="w-4 h-4 ml-2" />
                            </>
                          )}
                        </Button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <ShieldCheck className="w-4 h-4 text-green-600 shrink-0" />
                      <span>
                        Your API key is only used in memory to fetch your data
                        and is never saved to our database.
                      </span>
                    </div>
                  </>
                )}
              </form>
            </CardContent>
          </Card>

          {/* Step 2: Preview & Options */}
          {preview && !result && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  Preview {selectedProvider.name} Import
                </CardTitle>
                <CardDescription>
                  Review what was found and choose what to import. Re-running a
                  migration safely skips duplicates.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: "Campaigns", value: preview.counts.campaigns },
                    { label: "Affiliates", value: preview.counts.affiliates },
                    { label: "Links", value: preview.counts.links },
                    { label: "Coupons", value: preview.counts.coupons },
                    {
                      label: "Leads & Conversions",
                      value: preview.counts.referrals,
                    },
                    { label: "Commissions", value: preview.counts.commissions },
                    {
                      label: "Paid Payouts",
                      value: preview.counts.paidPayouts,
                    },
                    {
                      label: "Total Visitors",
                      value: preview.counts.totalVisitors,
                    },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-lg border p-3 bg-muted/30"
                    >
                      <div className="text-2xl font-bold tabular-nums">
                        {stat.value.toLocaleString()}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {stat.label}
                      </div>
                    </div>
                  ))}
                </div>

                {preview.campaigns.length > 0 && (
                  <div className="space-y-2">
                    <Label htmlFor="campaign-select">
                      Source campaign settings
                    </Label>
                    <select
                      id="campaign-select"
                      className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                      value={options.campaignExternalId || ""}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          campaignExternalId: e.target.value,
                        }))
                      }
                    >
                      {preview.campaigns.map((c) => (
                        <option key={c.externalId} value={c.externalId}>
                          {c.name} ({c.commissionValue}
                          {c.commissionType === "PERCENTAGE"
                            ? "%"
                            : ` ${c.currency}`}
                          , {c.cookieLifetimeValue}d cookie
                          {c.isDefault ? " • Default" : ""})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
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
                    <label
                      key={item.key}
                      className="flex items-start gap-2.5 text-sm cursor-pointer rounded-md border p-3 hover:bg-muted/30"
                    >
                      <Checkbox
                        checked={options[item.key]}
                        onCheckedChange={(checked) =>
                          setOptions((prev) => ({
                            ...prev,
                            [item.key]: Boolean(checked),
                          }))
                        }
                        className="mt-0.5"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>

                {preview.warnings.length > 0 && (
                  <Alert>
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Notes before importing</AlertTitle>
                    <AlertDescription>
                      <ul className="list-disc pl-4 mt-1 space-y-1 text-xs">
                        {preview.warnings.slice(0, 6).map((w, idx) => (
                          <li key={idx}>{w.message}</li>
                        ))}
                        {preview.warnings.length > 6 && (
                          <li>
                            And {preview.warnings.length - 6} more note(s).
                          </li>
                        )}
                      </ul>
                    </AlertDescription>
                  </Alert>
                )}

                <div className="flex flex-col sm:flex-row justify-end gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setPreview(null)}
                    disabled={importMutation.isPending}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    onClick={handleRunMigration}
                    disabled={importMutation.isPending || !credentialsReady}
                  >
                    {importMutation.isPending ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Migrating...
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4 mr-2" />
                        Start One-Click Migration
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Step 3: Result Report */}
          {result && (
            <Card className="border-green-200 dark:border-green-900">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg text-green-700 dark:text-green-400">
                  <CheckCircle2 className="w-5 h-5" />
                  Migration Completed
                </CardTitle>
                <CardDescription>
                  Your API key has been cleared from memory. Follow the Domain &
                  Tracking Setup step next to finish switching over.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                  <div className="rounded-lg border p-3">
                    <div className="font-bold text-lg">
                      {result.stats.affiliatesCreated}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Affiliates created ({result.stats.affiliatesSkipped}{" "}
                      skipped)
                    </div>
                  </div>
                  <div className="rounded-lg border p-3">
                    <div className="font-bold text-lg">
                      {result.stats.linksCreated + result.stats.linksReused}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Links ready ({result.stats.linksSyncedToRedis} synced to
                      edge)
                    </div>
                  </div>
                  <div className="rounded-lg border p-3">
                    <div className="font-bold text-lg">
                      {result.stats.commissionsCreated}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Commissions ({result.stats.commissionsSkipped} skipped)
                    </div>
                  </div>
                  <div className="rounded-lg border p-3">
                    <div className="font-bold text-lg">
                      {result.stats.payoutsCreated}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Paid payouts imported
                    </div>
                  </div>
                </div>

                {result.warnings.length > 0 && (
                  <Alert>
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>
                      Migration notes ({result.warnings.length})
                    </AlertTitle>
                    <AlertDescription>
                      <ul className="list-disc pl-4 mt-1 space-y-1 text-xs max-h-40 overflow-y-auto">
                        {result.warnings.map((w, idx) => (
                          <li key={idx}>{w.message}</li>
                        ))}
                      </ul>
                    </AlertDescription>
                  </Alert>
                )}

                <div className="flex flex-wrap gap-3 pt-2">
                  <Button onClick={() => setActiveTab("domain")}>
                    Continue to Domain & Tracking Setup
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                  <Button variant="outline" asChild>
                    <Link href={`/organization/${orgId}/dashboard/affiliates`}>
                      View Migrated Affiliates
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      ) : (
        /* Domain & Tracking Cutover Guide */
        <div className="space-y-6">
          {/* 1. Domain & DNS */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Globe className="w-5 h-5" />
                Step 1: Connect Your Affiliate Domain
              </CardTitle>
              <CardDescription>
                Point your custom domain (e.g.{" "}
                <code>
                  affiliates.
                  {
                    domainContext.websiteUrl
                      .replace(/^https?:\/\//, "")
                      .split("/")[0]
                  }
                </code>
                ) to RefearnApp, then remove the old platform&apos;s DNS record.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {domainContext.domains.length > 0 ? (
                <div className="rounded-lg border divide-y text-sm">
                  {domainContext.domains.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between p-3 gap-2"
                    >
                      <div className="font-mono text-xs sm:text-sm truncate">
                        {d.domainName}
                        {d.isPrimary && (
                          <span className="ml-2 text-[10px] font-sans font-medium px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                            Primary
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded-full shrink-0 ${
                          d.isVerified
                            ? "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                        }`}
                      >
                        {d.dnsStatus}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No domain connected yet. Add one in{" "}
                  <strong>Manage Domains</strong> first.
                </p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-lg border p-3 bg-muted/40 font-mono text-xs space-y-1">
                  <div className="font-sans font-semibold text-sm mb-2">
                    For a Subdomain (Recommended)
                  </div>
                  <div>
                    <b>Type:</b> CNAME
                  </div>
                  <div>
                    <b>Name:</b> affiliates (or your subdomain)
                  </div>
                  <div>
                    <b>Value:</b>{" "}
                    {domainContext.isSelfHosted
                      ? domainContext.cnameTarget
                      : "cname.vercel-dns.com"}
                  </div>
                </div>

                <div className="rounded-lg border p-3 bg-muted/40 font-mono text-xs space-y-1">
                  <div className="font-sans font-semibold text-sm mb-2">
                    For a Root / Apex Domain
                  </div>
                  <div>
                    <b>Type:</b> A
                  </div>
                  <div>
                    <b>Name:</b> @
                  </div>
                  <div>
                    <b>Value:</b>{" "}
                    {domainContext.isSelfHosted
                      ? domainContext.vpsIp
                      : "216.198.79.1"}
                  </div>
                </div>
              </div>

              {domainContext.isSelfHosted && (
                <p className="text-xs text-muted-foreground">
                  If using Cloudflare DNS, set Proxy status to{" "}
                  <strong>DNS only (grey cloud)</strong> until SSL is issued.
                </p>
              )}

              <Button variant="outline" size="sm" asChild>
                <Link href={`/organization/${orgId}/dashboard/manageDomains`}>
                  Open Manage Domains
                  <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                </Link>
              </Button>
            </CardContent>
          </Card>

          {/* 2. Tracking Script */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                Step 2: Swap Your Website Tracking Script
              </CardTitle>
              <CardDescription>
                Remove the old {selectedProvider.name} script tag (
                <code>{oldScriptHint}</code>) from your website{" "}
                <code>&lt;head&gt;</code> and paste this RefearnApp snippet.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <CodeSnippet
                title="RefearnApp Tracking Script"
                code={scriptSnippet}
                onCopy={handleCopy}
              />
              <p className="text-xs text-muted-foreground">
                Existing affiliate links using <code>?via=&lt;token&gt;</code>,{" "}
                <code>?ref=</code>, <code>?aff=</code>, or <code>?fpr=</code>{" "}
                are automatically recognized.
              </p>
            </CardContent>
          </Card>

          {/* 3. Signup Tracking */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                Step 3: Replace Signup Attribution Call
              </CardTitle>
              <CardDescription>
                Replace <code>{oldSignupHint}</code> with{" "}
                <code>trackSignup(email)</code> right after a user signs up so
                their referral is attributed to the affiliate.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <CodeSnippet
                title="RefearnApp trackSignup() Snippet"
                code={signupSnippet}
                onCopy={handleCopy}
              />
            </CardContent>
          </Card>

          {/* 4. Payment Provider Webhooks */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                Step 4: Connect Payment Provider & Notify Affiliates
              </CardTitle>
              <CardDescription>
                Make sure Stripe, Paddle, or Polar is connected so future
                renewals and sales track automatically. Then email migrated
                affiliates so they can claim their password.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button variant="outline" size="sm" asChild>
                <Link href={`/organization/${orgId}/dashboard/integration`}>
                  Open Integrations
                  <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                </Link>
              </Button>

              <CodeSnippet
                title="Affiliate Migration Announcement Template"
                code={affiliateNoticeTemplate}
                onCopy={handleCopy}
              />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
