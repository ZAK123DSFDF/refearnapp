import "server-only"
import { AppError } from "@/lib/exceptions"
import {
  CURRENCIES,
  type AffiliateStatus,
  type CommissionStatus,
  type Currency,
} from "@/db/schema"
import type {
  MigrationWarning,
  NormalizedAffiliate,
  NormalizedAffiliateLink,
  NormalizedCommission,
  NormalizedCoupon,
  NormalizedMigrationData,
  NormalizedPayout,
  NormalizedReferral,
} from "@/lib/types/migration"

const FP_API_BASE = "https://api.firstpromoter.com/api/v2/company"
const REQUEST_TIMEOUT_MS = 20_000

const SUPPORTED_CURRENCIES = new Set<string>(CURRENCIES)

function normalizeCurrency(
  raw: string | null | undefined,
  fallback: Currency = "USD"
): Currency {
  const upper = (raw || "").trim().toUpperCase()
  return SUPPORTED_CURRENCIES.has(upper) ? (upper as Currency) : fallback
}

function centsToDecimal(cents: number | string | null | undefined): string {
  const value = Number(cents ?? 0)
  if (!Number.isFinite(value)) return "0.00"
  return (value / 100).toFixed(2)
}

function toSafeDate(raw: string | null | undefined): Date {
  if (!raw) return new Date()
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed
}

function toOptionalDate(raw: string | null | undefined): Date | null {
  if (!raw) return null
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function mapPromoterStatus(raw: any): AffiliateStatus {
  if (raw?.archived_at) return "suspended"

  const campaigns = Array.isArray(raw?.promoter_campaigns)
    ? raw.promoter_campaigns
    : []
  const state = String(campaigns[0]?.state || "accepted").toLowerCase()

  switch (state) {
    case "pending":
      return "pending"
    case "rejected":
      return "rejected"
    case "blocked":
    case "inactive":
      return "suspended"
    case "accepted":
    case "not_set":
    default:
      return "active"
  }
}

function mapCommissionStatus(raw: any): CommissionStatus {
  if (raw?.is_paid === true) return "paid"

  const status = String(raw?.status || "pending").toLowerCase()
  if (status === "denied") return "rejected"

  const fraudCheck = String(raw?.fraud_check || "no_suspicion").toLowerCase()
  if (raw?.is_self_referral === true || fraudCheck !== "no_suspicion") {
    return "flagged"
  }

  if (status === "approved") return "approved"
  return "pending"
}

function unwrapList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[]
  if (
    payload &&
    typeof payload === "object" &&
    Array.isArray((payload as { data?: unknown }).data)
  ) {
    return (payload as { data: T[] }).data
  }
  return []
}

async function fpFetch<T>(
  apiKey: string,
  accountId: string,
  path: string
): Promise<T> {
  const url = `${FP_API_BASE}${path}`

  let res: Response
  try {
    res = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        "Account-ID": accountId.trim(),
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (err) {
    throw new AppError({
      status: 502,
      error: `FirstPromoter request failed: ${err instanceof Error ? err.message : "Network error"}`,
      toast: "Could not reach FirstPromoter API. Please try again.",
    })
  }

  if (res.status === 401) {
    throw new AppError({
      status: 401,
      error: "Invalid FirstPromoter API key.",
      toast:
        "Invalid FirstPromoter API key. Please check your key and Account ID.",
    })
  }

  if (res.status === 403) {
    throw new AppError({
      status: 403,
      error: `FirstPromoter API access denied for ${path}`,
      toast:
        "Access denied. Check your FirstPromoter Account ID and API key permissions.",
    })
  }

  if (res.status === 429) {
    throw new AppError({
      status: 429,
      error: "FirstPromoter rate limit reached.",
      toast:
        "FirstPromoter API rate limit reached. Please wait a moment and retry.",
    })
  }

  if (!res.ok) {
    const bodyText = await res.text().catch(() => "")
    throw new AppError({
      status: res.status,
      error: `FirstPromoter API error (${res.status}) on ${path}: ${bodyText.slice(0, 200)}`,
      toast: `FirstPromoter API returned an error (${res.status}).`,
    })
  }

  return (await res.json()) as T
}

async function fetchList<T>(
  apiKey: string,
  accountId: string,
  path: string,
  options?: {
    optional?: boolean
    warnings?: MigrationWarning[]
    scope?: MigrationWarning["scope"]
  }
): Promise<T[]> {
  try {
    const payload = await fpFetch<unknown>(apiKey, accountId, path)
    return unwrapList<T>(payload)
  } catch (err) {
    if (
      options?.optional &&
      err instanceof AppError &&
      (err.status === 403 || err.status === 404)
    ) {
      options.warnings?.push({
        scope: options.scope || "campaign",
        message: `Skipped ${path}: not available for this FirstPromoter key (${err.status}).`,
      })
      return []
    }
    throw err
  }
}

export async function fetchFirstPromoterData(
  rawApiKey: string,
  rawAccountId: string | undefined,
  fallbackCurrency: Currency = "USD"
): Promise<NormalizedMigrationData> {
  const apiKey = rawApiKey.trim()
  const accountId = (rawAccountId || "").trim()

  if (!apiKey) {
    throw new AppError({
      status: 400,
      error: "Missing FirstPromoter API key.",
      toast: "Please paste your FirstPromoter API key.",
    })
  }

  if (!accountId) {
    throw new AppError({
      status: 400,
      error: "Missing FirstPromoter Account ID.",
      toast:
        "Please enter your FirstPromoter Account ID (Settings → Integrations).",
    })
  }

  const warnings: MigrationWarning[] = []

  // 1. Promoters (validates both Bearer key and Account-ID immediately)
  const rawPromoters = await fetchList<any>(apiKey, accountId, "/promoters")

  const affiliateMap = new Map<string, NormalizedAffiliate>()
  const linkByTokenKey = new Map<string, NormalizedAffiliateLink>()
  const promoterCampaignMap = new Map<
    string,
    { promoterExternalId: string; refToken: string | null }
  >()
  const couponMap = new Map<string, NormalizedCoupon>()

  const upsertLink = (params: {
    externalId: string
    promoterExternalId: string
    token: string
    url: string | null
    visitors?: number
    leads?: number
    conversions?: number
  }): NormalizedAffiliateLink => {
    const key = `${params.promoterExternalId}:::${params.token}`
    const existing = linkByTokenKey.get(key)
    if (existing) {
      if ((params.visitors ?? 0) > existing.visitors) {
        existing.visitors = params.visitors ?? 0
      }
      if (!existing.url && params.url) existing.url = params.url
      return existing
    }

    const link: NormalizedAffiliateLink = {
      externalId: params.externalId,
      affiliateExternalId: params.promoterExternalId,
      token: params.token,
      url: params.url,
      visitors: Math.max(0, Number(params.visitors ?? 0)),
      leads: Math.max(0, Number(params.leads ?? 0)),
      conversions: Math.max(0, Number(params.conversions ?? 0)),
    }
    linkByTokenKey.set(key, link)
    const aff = affiliateMap.get(params.promoterExternalId)
    if (aff) aff.links.push(link)
    return link
  }

  for (const raw of rawPromoters) {
    const email = String(raw.email || "").trim().toLowerCase()
    if (!email) {
      warnings.push({
        scope: "affiliate",
        externalId: String(raw.id || ""),
        message: "Skipped a FirstPromoter promoter with no email address.",
      })
      continue
    }

    const promoterId = String(raw.id)
    const profile = raw.profile || {}
    const fullName =
      String(raw.name || "").trim() ||
      [profile.first_name, profile.last_name]
        .filter(Boolean)
        .join(" ")
        .trim() ||
      String(profile.company_name || "").trim() ||
      email.split("@")[0] ||
      "Promoter"

    const pCampaigns = Array.isArray(raw.promoter_campaigns)
      ? raw.promoter_campaigns
      : []

    const normalizedAff: NormalizedAffiliate = {
      externalId: promoterId,
      name: fullName,
      email,
      status: mapPromoterStatus(raw),
      paypalEmail: null,
      wiseEmail: null,
      websiteUrl: profile.website ? String(profile.website) : null,
      onboardingCompleted:
        typeof raw.is_confirmed === "boolean" ? raw.is_confirmed : true,
      campaignExternalId: pCampaigns[0]?.campaign_id
        ? String(pCampaigns[0].campaign_id)
        : null,
      createdAt: toSafeDate(raw.joined_at || raw.first_event_at),
      links: [],
    }
    affiliateMap.set(promoterId, normalizedAff)

    const totalClicks = Math.max(0, Number(raw.stats?.clicks_count ?? 0))
    const totalLeads = Math.max(0, Number(raw.stats?.referrals_count ?? 0))
    const totalConversions = Math.max(
      0,
      Number(raw.stats?.customers_count ?? 0)
    )

    pCampaigns.forEach((pc: any, idx: number) => {
      const refToken = pc?.ref_token ? String(pc.ref_token).trim() : null
      if (pc?.id !== undefined && pc?.id !== null) {
        promoterCampaignMap.set(String(pc.id), {
          promoterExternalId: promoterId,
          refToken,
        })
      }

      if (refToken) {
        upsertLink({
          externalId: String(pc.id ?? `fp_pc_${promoterId}_${idx}`),
          promoterExternalId: promoterId,
          token: refToken,
          url: pc.ref_link ? String(pc.ref_link) : null,
          // Attach aggregate promoter stats to the primary link only to avoid double-counting
          visitors: idx === 0 ? totalClicks : 0,
          leads: idx === 0 ? totalLeads : 0,
          conversions: idx === 0 ? totalConversions : 0,
        })
      }

      if (pc?.coupon) {
        const code = String(pc.coupon).trim()
        const key = `fp_code_${code.toUpperCase()}`
        if (code && !couponMap.has(key)) {
          couponMap.set(key, {
            externalId: `fp_coupon_${pc.id ?? code}`,
            stripeCouponId: null,
            code,
            provider: "stripe",
            isActive: true,
            affiliateExternalId: promoterId,
          })
        }
      }
    })
  }

  // 2. Promoter Campaigns (enriches ref_token + promoter_campaign_id lookup)
  const rawPromoterCampaigns = await fetchList<any>(
    apiKey,
    accountId,
    "/promoter_campaigns",
    { optional: true, warnings, scope: "link" }
  )

  for (const pc of rawPromoterCampaigns) {
    const promoterId = pc?.promoter_id
      ? String(pc.promoter_id)
      : pc?.promoter?.id
        ? String(pc.promoter.id)
        : null
    if (!promoterId) continue

    const refToken = pc?.ref_token ? String(pc.ref_token).trim() : null
    if (pc?.id !== undefined && pc?.id !== null) {
      promoterCampaignMap.set(String(pc.id), {
        promoterExternalId: promoterId,
        refToken,
      })
    }

    if (refToken && affiliateMap.has(promoterId)) {
      upsertLink({
        externalId: String(pc.id ?? `fp_pc_${promoterId}_${refToken}`),
        promoterExternalId: promoterId,
        token: refToken,
        url: pc.ref_link ? String(pc.ref_link) : null,
        visitors: Number(pc.stats?.clicks_count ?? 0),
        leads: Number(pc.stats?.referrals_count ?? 0),
        conversions: Number(pc.stats?.customers_count ?? 0),
      })
    }
  }

  // 3. Promo Codes
  const rawPromoCodes = await fetchList<any>(
    apiKey,
    accountId,
    "/promo_codes",
    { optional: true, warnings, scope: "coupon" }
  )

  for (const pc of rawPromoCodes) {
    if (!pc?.code) continue
    const code = String(pc.code).trim()
    const pcInfo =
      pc.promoter_campaign_id !== undefined && pc.promoter_campaign_id !== null
        ? promoterCampaignMap.get(String(pc.promoter_campaign_id))
        : undefined
    const extId = String(pc.ext_id || `fp_promo_${pc.id}`)

    // Replace nested code placeholder if the dedicated endpoint gave us the real ext_id/archived state
    couponMap.delete(`fp_code_${code.toUpperCase()}`)
    couponMap.set(extId, {
      externalId: extId,
      stripeCouponId: null,
      code,
      provider: "stripe",
      isActive: !pc.archived_at,
      affiliateExternalId: pcInfo?.promoterExternalId ?? null,
    })
  }

  // 4. Referrals
  const rawReferrals = await fetchList<any>(apiKey, accountId, "/referrals", {
    optional: true,
    warnings,
    scope: "referral",
  })

  const referrals: NormalizedReferral[] = rawReferrals.map((r) => {
    const pcId = r.promoter_campaign?.id
      ? String(r.promoter_campaign.id)
      : null
    const pcInfo = pcId ? promoterCampaignMap.get(pcId) : undefined
    const promoterId = r.promoter_campaign?.promoter_id
      ? String(r.promoter_campaign.promoter_id)
      : r.promoter_campaign?.promoter?.id
        ? String(r.promoter_campaign.promoter.id)
        : pcInfo?.promoterExternalId ?? null
    const aff = promoterId ? affiliateMap.get(promoterId) : undefined
    const stateStr = String(r.state || "signup").toLowerCase()
    const isConverted =
      Boolean(r.customer_since) ||
      stateStr === "active" ||
      stateStr === "subscribed"

    return {
      externalId: String(r.id),
      affiliateExternalId: promoterId,
      affiliateEmail:
        aff?.email ??
        (r.promoter_campaign?.promoter?.email
          ? String(r.promoter_campaign.promoter.email).trim().toLowerCase()
          : null),
      linkToken: pcInfo?.refToken ?? aff?.links[0]?.token ?? null,
      signupEmail: r.email ? String(r.email).trim().toLowerCase() : null,
      customerId: r.uid ? String(r.uid) : `fp_ref_${r.id}`,
      state: isConverted ? "conversion" : "lead",
      signedAt: toSafeDate(r.created_at),
      convertedAt: toOptionalDate(r.customer_since),
    }
  })

  // 5. Commissions (cash only; protect duplicate event_ids from splits/refunds)
  const rawCommissions = await fetchList<any>(
    apiKey,
    accountId,
    "/commissions",
    { optional: true, warnings, scope: "commission" }
  )

  let skippedNonCashCommissions = 0
  const cashCommissions = rawCommissions.filter((c) => {
    const unit = String(c.unit || "cash").toLowerCase()
    if (unit !== "cash") {
      skippedNonCashCommissions += 1
      return false
    }
    return true
  })

  const eventIdCounts = new Map<string, number>()
  for (const c of cashCommissions) {
    if (c.event_id) {
      const id = String(c.event_id)
      eventIdCounts.set(id, (eventIdCounts.get(id) ?? 0) + 1)
    }
  }

  const commissions: NormalizedCommission[] = cashCommissions.map((c) => {
    const pcId = c.promoter_campaign?.id
      ? String(c.promoter_campaign.id)
      : null
    const pcInfo = pcId ? promoterCampaignMap.get(pcId) : undefined
    const promoterId = c.promoter_campaign?.promoter_id
      ? String(c.promoter_campaign.promoter_id)
      : c.promoter_campaign?.promoter?.id
        ? String(c.promoter_campaign.promoter.id)
        : pcInfo?.promoterExternalId ?? null
    const aff = promoterId ? affiliateMap.get(promoterId) : undefined

    const rawCurrency = String(
      c.original_sale_currency || fallbackCurrency
    ).toUpperCase()
    const currency = normalizeCurrency(rawCurrency, fallbackCurrency)
    const saleAmountCents = Number(c.sale_amount ?? 0)
    const commAmountCents = Number(c.amount ?? 0)
    const isRefund = commAmountCents < 0 || saleAmountCents < 0

    const rawEventId = c.event_id ? String(c.event_id) : null
    const transactionId =
      rawEventId && (eventIdCounts.get(rawEventId) ?? 0) === 1
        ? rawEventId
        : `fp_comm_${c.id}`

    const status = mapCommissionStatus(c)
    const refEmail = c.referral?.email
      ? String(c.referral.email).trim().toLowerCase()
      : null

    return {
      externalId: String(c.id),
      saleExternalId: rawEventId,
      transactionId,
      paymentProvider: "stripe",
      customerId: c.referral?.uid
        ? String(c.referral.uid)
        : c.referral?.id
          ? `fp_ref_${c.referral.id}`
          : `fp_cus_${c.id}`,
      buyerEmail: refEmail,
      affiliateExternalId: promoterId,
      affiliateEmail:
        aff?.email ??
        (c.promoter_campaign?.promoter?.email
          ? String(c.promoter_campaign.promoter.email).trim().toLowerCase()
          : null),
      linkToken: pcInfo?.refToken ?? aff?.links[0]?.token ?? null,
      referralExternalId: c.referral?.id ? String(c.referral.id) : null,
      amount: centsToDecimal(saleAmountCents),
      currency,
      rawAmount: centsToDecimal(saleAmountCents),
      rawCurrency,
      commission: centsToDecimal(commAmountCents),
      status,
      reason: isRefund ? "refund" : "one_time",
      holdUntil: null,
      paidAt:
        status === "paid" ? toOptionalDate(c.status_updated_at) : null,
      refundedAt: isRefund
        ? toOptionalDate(c.status_updated_at || c.created_at)
        : null,
      createdAt: toSafeDate(c.created_at),
    }
  })

  // 6. Payouts (cash only; completed -> paid history)
  const rawPayouts = await fetchList<any>(apiKey, accountId, "/payouts", {
    optional: true,
    warnings,
    scope: "payout",
  })

  let skippedNonCashPayouts = 0
  const payouts: NormalizedPayout[] = []
  for (const p of rawPayouts) {
    const unit = String(p.unit || "cash").toLowerCase()
    if (unit !== "cash") {
      skippedNonCashPayouts += 1
      continue
    }

    const promoterId = p.promoter?.id ? String(p.promoter.id) : null
    const aff = promoterId ? affiliateMap.get(promoterId) : undefined
    const statusStr = String(p.status || "pending").toLowerCase()
    const state: NormalizedPayout["state"] =
      statusStr === "completed"
        ? "paid"
        : statusStr === "processing"
          ? "processing"
          : "pending"

    payouts.push({
      externalId: String(p.id),
      affiliateExternalId: promoterId,
      affiliateEmail:
        aff?.email ??
        (p.promoter?.email
          ? String(p.promoter.email).trim().toLowerCase()
          : null),
      amount: centsToDecimal(p.amount),
      currency: fallbackCurrency,
      state,
      paidAt: toOptionalDate(p.paid_at),
      createdAt: toSafeDate(p.created_at),
    })
  }

  // Helpful warnings
  if (affiliateMap.size > 0) {
    warnings.push({
      scope: "affiliate",
      message:
        "FirstPromoter's v2 API does not expose payout destination emails (PayPal/Wise/Bank). Migrated promoters should add their payout method after signing in.",
    })
  }
  warnings.push({
    scope: "campaign",
    message:
      "FirstPromoter campaign commission rules are not imported automatically. Please review your commission rate, cookie lifetime, and payout threshold in Settings.",
  })
  if (couponMap.size > 0) {
    warnings.push({
      scope: "coupon",
      message:
        "FirstPromoter's API does not return promo code discount amounts. Imported promo codes default to 0% discount—please review them on the Coupons page.",
    })
  }
  if (skippedNonCashCommissions > 0) {
    warnings.push({
      scope: "commission",
      message: `Skipped ${skippedNonCashCommissions} non-cash commission(s) (credits, points, free months, or discounts).`,
    })
  }
  if (skippedNonCashPayouts > 0) {
    warnings.push({
      scope: "payout",
      message: `Skipped ${skippedNonCashPayouts} non-cash payout(s).`,
    })
  }
  if (payouts.some((p) => p.state === "paid")) {
    warnings.push({
      scope: "payout",
      message:
        "FirstPromoter payout amounts were converted from minor units (cents). Please spot-check your imported Payout History totals.",
    })
  }

  return {
    provider: "firstpromoter",
    campaigns: [],
    affiliates: Array.from(affiliateMap.values()),
    links: Array.from(linkByTokenKey.values()),
    coupons: Array.from(couponMap.values()),
    referrals,
    commissions,
    payouts,
    warnings,
  }
}
