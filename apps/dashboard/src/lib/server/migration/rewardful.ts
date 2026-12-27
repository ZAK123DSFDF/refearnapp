import "server-only"
import { AppError } from "@/lib/exceptions"
import {
  CURRENCIES,
  type AffiliateStatus,
  type CommissionStatus,
  type Currency,
  type PaymentProvider,
} from "@/db/schema"
import type {
  MigrationWarning,
  NormalizedAffiliate,
  NormalizedAffiliateLink,
  NormalizedCampaign,
  NormalizedCommission,
  NormalizedCoupon,
  NormalizedMigrationData,
  NormalizedPayout,
  NormalizedReferral,
} from "@/lib/types/migration"

const REWARDFUL_API_BASE = "https://api.getrewardful.com/v1"
const PAGE_LIMIT = 100
const MAX_PAGES = 200
const REQUEST_TIMEOUT_MS = 20_000

const SUPPORTED_CURRENCIES = new Set<string>(CURRENCIES)

function normalizeCurrency(
  raw: string | null | undefined,
  fallback: Currency = "USD"
): Currency {
  const upper = (raw || "").trim().toUpperCase()
  return SUPPORTED_CURRENCIES.has(upper) ? (upper as Currency) : fallback
}

function centsToDecimal(cents: number | null | undefined): string {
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

function buildAuthHeader(apiKey: string): string {
  const encoded = Buffer.from(`${apiKey.trim()}:`).toString("base64")
  return `Basic ${encoded}`
}

function mapAffiliateState(state: string | null | undefined): AffiliateStatus {
  switch ((state || "").toLowerCase()) {
    case "active":
      return "active"
    case "disabled":
    case "suspicious":
      return "suspended"
    default:
      return "active"
  }
}

function mapCommissionState(
  state: string | null | undefined
): CommissionStatus {
  switch ((state || "").toLowerCase()) {
    case "paid":
      return "paid"
    case "due":
      return "approved"
    case "voided":
      return "rejected"
    case "pending":
    default:
      return "pending"
  }
}

function mapPaymentProvider(
  platform: string | null | undefined
): PaymentProvider {
  const normalized = (platform || "").toLowerCase()
  if (normalized === "paddle") return "paddle"
  if (normalized === "polar") return "polar"
  return "stripe"
}

interface RewardfulListResponse<T> {
  pagination?: {
    showing_from?: number
    showing_to?: number
    total_pages?: number
    total_count?: number
    limit?: number
    current_page?: number
    next_page?: number | null
  }
  data?: T[]
}

async function rewardfulFetch<T>(
  apiKey: string,
  path: string,
  searchParams?: URLSearchParams
): Promise<T> {
  const url = new URL(`${REWARDFUL_API_BASE}${path}`)
  if (searchParams) {
    searchParams.forEach((value, key) => url.searchParams.append(key, value))
  }

  let res: Response
  try {
    res = await fetch(url.toString(), {
      method: "GET",
      headers: {
        Authorization: buildAuthHeader(apiKey),
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (err) {
    throw new AppError({
      status: 502,
      error: `Rewardful request failed: ${err instanceof Error ? err.message : "Network error"}`,
      toast: "Could not reach Rewardful API. Please try again.",
    })
  }

  if (res.status === 401) {
    throw new AppError({
      status: 401,
      error: "Invalid Rewardful API Secret.",
      toast: "Invalid Rewardful API Secret. Please check your key and try again.",
    })
  }

  if (res.status === 403) {
    throw new AppError({
      status: 403,
      error: `Rewardful API access denied for ${path}`,
      toast: "Your Rewardful API key does not have permission for this resource.",
    })
  }

  if (res.status === 429) {
    throw new AppError({
      status: 429,
      error: "Rewardful rate limit reached.",
      toast: "Rewardful API rate limit reached. Please wait a moment and retry.",
    })
  }

  if (!res.ok) {
    const bodyText = await res.text().catch(() => "")
    throw new AppError({
      status: res.status,
      error: `Rewardful API error (${res.status}) on ${path}: ${bodyText.slice(0, 200)}`,
      toast: `Rewardful API returned an error (${res.status}).`,
    })
  }

  return (await res.json()) as T
}

async function fetchAllPages<T>(
  apiKey: string,
  path: string,
  baseParams: Array<[string, string]> = [],
  options?: {
    optional?: boolean
    warnings?: MigrationWarning[]
    scope?: MigrationWarning["scope"]
  }
): Promise<T[]> {
  const results: T[] = []
  let page = 1

  while (page <= MAX_PAGES) {
    const params = new URLSearchParams()
    for (const [k, v] of baseParams) params.append(k, v)
    params.set("limit", String(PAGE_LIMIT))
    params.set("page", String(page))

    let payload: RewardfulListResponse<T> | T[]
    try {
      payload = await rewardfulFetch<RewardfulListResponse<T> | T[]>(
        apiKey,
        path,
        params
      )
    } catch (err) {
      if (
        options?.optional &&
        err instanceof AppError &&
        (err.status === 403 || err.status === 404)
      ) {
        options.warnings?.push({
          scope: options.scope || "campaign",
          message: `Skipped ${path}: not available on this Rewardful plan (${err.status}).`,
        })
        return []
      }
      throw err
    }

    if (Array.isArray(payload)) {
      results.push(...payload)
      if (payload.length < PAGE_LIMIT) break
      page += 1
      continue
    }

    const items = Array.isArray(payload?.data) ? payload.data : []
    results.push(...items)

    const pagination = payload?.pagination
    if (!pagination) {
      if (items.length < PAGE_LIMIT) break
      page += 1
      continue
    }

    const hasNext =
      (pagination.next_page !== null && pagination.next_page !== undefined) ||
      (pagination.total_pages !== undefined && page < pagination.total_pages)

    if (!hasNext || items.length === 0) break
    page += 1
  }

  return results
}

function normalizeCampaign(raw: any): NormalizedCampaign {
  const isPercent = (raw?.reward_type || "").toLowerCase() !== "amount"
  const rawCurrency = isPercent
    ? raw?.minimum_payout_currency
    : raw?.commission_amount_currency || raw?.minimum_payout_currency
  const currency = normalizeCurrency(rawCurrency, "USD")

  const maxMonths = Number(raw?.max_commission_period_months)
  const hasMaxMonths = Number.isFinite(maxMonths) && maxMonths > 0

  return {
    externalId: String(raw.id),
    name: String(raw.name || "Imported Campaign"),
    url: raw.url ? String(raw.url) : null,
    isDefault: Boolean(raw.default),
    programType: raw.private ? "invite_only" : "open",
    commissionType: isPercent ? "PERCENTAGE" : "FLAT_FEE",
    commissionValue: isPercent
      ? Number(raw.commission_percent ?? 0).toFixed(2)
      : centsToDecimal(raw.commission_amount_cents),
    commissionDurationValue: hasMaxMonths ? Math.round(maxMonths) : 10,
    commissionDurationUnit: hasMaxMonths ? "month" : "year",
    cookieLifetimeValue: Math.max(
      1,
      Math.round(Number(raw.days_before_referrals_expire ?? 30))
    ),
    cookieLifetimeUnit: "day",
    minimumPayoutThreshold: centsToDecimal(raw.minimum_payout_cents),
    holdPeriodDays: Math.max(
      0,
      Math.round(Number(raw.days_until_commissions_are_due ?? 30))
    ),
    currency,
    stripeCouponId: raw.stripe_coupon_id ? String(raw.stripe_coupon_id) : null,
    visitors: Math.max(0, Number(raw.visitors ?? 0)),
    leads: Math.max(0, Number(raw.leads ?? 0)),
    conversions: Math.max(0, Number(raw.conversions ?? 0)),
    affiliatesCount: Math.max(0, Number(raw.affiliates ?? 0)),
  }
}

export async function fetchRewardfulData(
  rawApiKey: string,
  fallbackCurrency: Currency = "USD"
): Promise<NormalizedMigrationData> {
  const apiKey = rawApiKey.trim()
  if (!apiKey) {
    throw new AppError({
      status: 400,
      error: "Missing Rewardful API Secret.",
      toast: "Please paste your Rewardful API Secret.",
    })
  }

  const warnings: MigrationWarning[] = []

  // 1. Campaigns (also serves as immediate API key validation)
  const rawCampaigns = await fetchAllPages<any>(apiKey, "/campaigns")
  const campaigns = rawCampaigns.map(normalizeCampaign)
  const campaignCouponMap = new Map<string, string>()
  for (const c of campaigns) {
    if (c.stripeCouponId) campaignCouponMap.set(c.externalId, c.stripeCouponId)
  }

  // 2. Affiliates (expanded with campaign + links)
  const rawAffiliates = await fetchAllPages<any>(apiKey, "/affiliates", [
    ["expand[]", "campaign"],
    ["expand[]", "links"],
  ])

  const affiliateMap = new Map<string, NormalizedAffiliate>()
  const linkMap = new Map<string, NormalizedAffiliateLink>()
  const couponMap = new Map<string, NormalizedCoupon>()

  for (const raw of rawAffiliates) {
    const email = String(raw.email || "").trim().toLowerCase()
    if (!email) {
      warnings.push({
        scope: "affiliate",
        externalId: String(raw.id || ""),
        message: "Skipped an affiliate with no email address.",
      })
      continue
    }

    const fullName = [raw.first_name, raw.last_name]
      .filter(Boolean)
      .join(" ")
      .trim()

    const nestedLinks: NormalizedAffiliateLink[] = Array.isArray(raw.links)
      ? raw.links
          .filter((l: any) => l?.token)
          .map((l: any) => ({
            externalId: String(l.id),
            affiliateExternalId: String(raw.id),
            token: String(l.token).trim(),
            url: l.url ? String(l.url) : null,
            visitors: Math.max(0, Number(l.visitors ?? 0)),
            leads: Math.max(0, Number(l.leads ?? 0)),
            conversions: Math.max(0, Number(l.conversions ?? 0)),
          }))
      : []

    for (const link of nestedLinks) {
      linkMap.set(link.externalId, link)
    }

    const wiseEmail =
      raw.wise_email && String(raw.wise_email).trim()
        ? String(raw.wise_email).trim().toLowerCase()
        : null

    const paypalEmail =
      raw.paypal_email && String(raw.paypal_email).trim()
        ? String(raw.paypal_email).trim().toLowerCase()
        : null

    const normalizedAff: NormalizedAffiliate = {
      externalId: String(raw.id),
      name: fullName || email.split("@")[0] || "Affiliate",
      email,
      status: mapAffiliateState(raw.state),
      paypalEmail,
      wiseEmail,
      campaignExternalId: raw.campaign?.id ? String(raw.campaign.id) : null,
      createdAt: toSafeDate(raw.created_at),
      links: nestedLinks,
    }

    affiliateMap.set(normalizedAff.externalId, normalizedAff)

    if (raw.coupon?.external_id && raw.coupon?.token) {
      const extId = String(raw.coupon.external_id)
      const campCoupon = normalizedAff.campaignExternalId
        ? campaignCouponMap.get(normalizedAff.campaignExternalId) ?? null
        : null
      couponMap.set(extId, {
        externalId: extId,
        stripeCouponId: campCoupon,
        code: String(raw.coupon.token).trim(),
        provider: "stripe",
        isActive: !raw.coupon.archived,
        affiliateExternalId: normalizedAff.externalId,
      })
    }
  }

  // 3. Dedicated affiliate links endpoint (in case any link wasn't nested)
  const rawLinks = await fetchAllPages<any>(apiKey, "/affiliate_links", [], {
    optional: true,
    warnings,
    scope: "link",
  })
  for (const l of rawLinks) {
    if (!l?.token || !l?.affiliate_id) continue
    const extId = String(l.id)
    if (!linkMap.has(extId)) {
      const normalizedLink: NormalizedAffiliateLink = {
        externalId: extId,
        affiliateExternalId: String(l.affiliate_id),
        token: String(l.token).trim(),
        url: l.url ? String(l.url) : null,
        visitors: Math.max(0, Number(l.visitors ?? 0)),
        leads: Math.max(0, Number(l.leads ?? 0)),
        conversions: Math.max(0, Number(l.conversions ?? 0)),
      }
      linkMap.set(extId, normalizedLink)
      const parentAff = affiliateMap.get(normalizedLink.affiliateExternalId)
      if (parentAff) parentAff.links.push(normalizedLink)
    }
  }

  // 4. Affiliate coupons
  const rawCoupons = await fetchAllPages<any>(
    apiKey,
    "/affiliate_coupons",
    [],
    { optional: true, warnings, scope: "coupon" }
  )
  for (const c of rawCoupons) {
    if (!c?.external_id || !c?.token) continue
    const extId = String(c.external_id)
    const affExtId = c.affiliate_id ? String(c.affiliate_id) : null
    const aff = affExtId ? affiliateMap.get(affExtId) : undefined
    const campCoupon = aff?.campaignExternalId
      ? campaignCouponMap.get(aff.campaignExternalId) ?? null
      : null
    couponMap.set(extId, {
      externalId: extId,
      stripeCouponId: campCoupon,
      code: String(c.token).trim(),
      provider: "stripe",
      isActive: !c.archived,
      affiliateExternalId: affExtId,
    })
  }

  // 5. Referrals (leads & conversions only — anonymous visitors are handled as link click counts)
  const rawReferrals = await fetchAllPages<any>(
    apiKey,
    "/referrals",
    [
      ["conversion_state[]", "lead"],
      ["conversion_state[]", "conversion"],
      ["expand[]", "affiliate"],
    ],
    { optional: true, warnings, scope: "referral" }
  )

  const referrals: NormalizedReferral[] = rawReferrals.map((r) => {
    const rawState = String(r.conversion_state || "lead").toLowerCase()
    const state: NormalizedReferral["state"] =
      rawState === "conversion"
        ? "conversion"
        : rawState === "visitor"
          ? "visitor"
          : "lead"

    return {
      externalId: String(r.id),
      affiliateExternalId: r.affiliate?.id ? String(r.affiliate.id) : null,
      affiliateEmail: r.affiliate?.email
        ? String(r.affiliate.email).trim().toLowerCase()
        : null,
      linkToken: r.link?.token ? String(r.link.token).trim() : null,
      signupEmail: r.customer?.email
        ? String(r.customer.email).trim().toLowerCase()
        : null,
      customerId: r.customer?.id
        ? String(r.customer.id)
        : r.stripe_customer_id
          ? String(r.stripe_customer_id)
          : null,
      state,
      signedAt: toSafeDate(r.became_lead_at || r.created_at),
      convertedAt: toOptionalDate(r.became_conversion_at),
    }
  })

  // 6. Commissions (expanded with sale -> referral -> customer & affiliate)
  const rawCommissions = await fetchAllPages<any>(
    apiKey,
    "/commissions",
    [["expand[]", "sale"]],
    { optional: true, warnings, scope: "commission" }
  )

  const commissions: NormalizedCommission[] = rawCommissions.map((c) => {
    const sale = c.sale || null
    const referral = sale?.referral || null
    const customer = referral?.customer || null
    const aff = sale?.affiliate || null

    const rawCurrency = String(
      sale?.currency || c.currency || fallbackCurrency
    ).toUpperCase()
    const currency = normalizeCurrency(rawCurrency, fallbackCurrency)
    const saleAmountCents =
      sale?.sale_amount_cents ?? sale?.charge_amount_cents ?? 0
    const saleAmount = centsToDecimal(saleAmountCents)
    const commissionAmount = centsToDecimal(c.amount)
    const paymentProvider = mapPaymentProvider(customer?.platform)

    const transactionId = sale?.stripe_charge_id
      ? String(sale.stripe_charge_id)
      : sale?.external_id
        ? String(sale.external_id)
        : `rf_comm_${c.id}`

    const customerId = customer?.id
      ? String(customer.id)
      : referral?.stripe_customer_id
        ? String(referral.stripe_customer_id)
        : `rf_cus_${referral?.id || c.id}`

    const isRefund = Number(sale?.refund_amount_cents ?? 0) > 0

    return {
      externalId: String(c.id),
      saleExternalId: sale?.id ? String(sale.id) : null,
      transactionId,
      paymentProvider,
      customerId,
      buyerEmail: customer?.email
        ? String(customer.email).trim().toLowerCase()
        : null,
      affiliateExternalId: aff?.id ? String(aff.id) : null,
      affiliateEmail: aff?.email
        ? String(aff.email).trim().toLowerCase()
        : null,
      linkToken: referral?.link?.token
        ? String(referral.link.token).trim()
        : null,
      referralExternalId: referral?.id ? String(referral.id) : null,
      amount: saleAmount,
      currency,
      rawAmount: saleAmount,
      rawCurrency,
      commission: commissionAmount,
      status: mapCommissionState(c.state),
      reason: isRefund ? "refund" : "one_time",
      holdUntil: toOptionalDate(c.due_at),
      paidAt: toOptionalDate(c.paid_at),
      refundedAt: isRefund ? toOptionalDate(c.voided_at || c.updated_at) : null,
      createdAt: toSafeDate(sale?.charged_at || c.created_at),
    }
  })

  // 7. Payouts (expanded with affiliate)
  const rawPayouts = await fetchAllPages<any>(
    apiKey,
    "/payouts",
    [["expand[]", "affiliate"]],
    { optional: true, warnings, scope: "payout" }
  )

  const payouts: NormalizedPayout[] = rawPayouts.map((p) => {
    const rawState = String(p.state || "pending").toLowerCase()
    const state: NormalizedPayout["state"] =
      rawState === "paid" ||
      rawState === "due" ||
      rawState === "processing"
        ? rawState
        : "pending"

    return {
      externalId: String(p.id),
      affiliateExternalId: p.affiliate?.id ? String(p.affiliate.id) : null,
      affiliateEmail: p.affiliate?.email
        ? String(p.affiliate.email).trim().toLowerCase()
        : null,
      amount: centsToDecimal(p.amount),
      currency: normalizeCurrency(p.currency, fallbackCurrency),
      state,
      paidAt: toOptionalDate(p.paid_at),
      createdAt: toSafeDate(p.created_at),
    }
  })

  if (couponMap.size > 0) {
    warnings.push({
      scope: "coupon",
      message:
        "Rewardful's API does not return coupon discount amounts. Imported coupons default to 0% discount—please review them on the Coupons page.",
    })
  }

  return {
    provider: "rewardful",
    campaigns,
    affiliates: Array.from(affiliateMap.values()),
    links: Array.from(linkMap.values()),
    coupons: Array.from(couponMap.values()),
    referrals,
    commissions,
    payouts,
    warnings,
  }
}
