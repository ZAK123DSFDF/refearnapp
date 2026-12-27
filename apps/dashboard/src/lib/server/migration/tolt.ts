import "server-only"
import { AppError } from "@/lib/exceptions"
import {
  CURRENCIES,
  type AffiliateInvoiceReason,
  type AffiliateStatus,
  type CommissionStatus,
  type Currency,
  type DurationUnit,
  type PaymentProvider,
  type ValueType,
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

const TOLT_API_BASE = "https://platform.tolt.com"
const PAGE_LIMIT = 100
const MAX_PAGES = 200
const MAX_CLICK_PAGES = 50
const REQUEST_TIMEOUT_MS = 20_000

const SUPPORTED_CURRENCIES = new Set<string>(CURRENCIES)

function normalizeCurrency(
  raw: string | null | undefined,
  fallback: Currency = "USD"
): Currency {
  const upper = (raw || "").trim().toUpperCase()
  return SUPPORTED_CURRENCIES.has(upper) ? (upper as Currency) : fallback
}

function centsToDecimal(cents: string | number | null | undefined): string {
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

function mapPartnerStatus(status: string | null | undefined): AffiliateStatus {
  switch ((status || "").toLowerCase()) {
    case "pending":
      return "pending"
    case "rejected":
      return "rejected"
    case "suspended":
      return "suspended"
    case "active":
    default:
      return "active"
  }
}

function mapCommissionStatus(
  status: string | null | undefined,
  isSelfReferral?: boolean | null
): CommissionStatus {
  const normalized = (status || "").toLowerCase()
  if (normalized === "paid") return "paid"
  if (normalized === "approved") return "approved"
  if (normalized === "rejected" || normalized === "declined") return "rejected"
  if (isSelfReferral) return "flagged"
  return "pending"
}

function mapPaymentProvider(
  source: string | null | undefined
): PaymentProvider {
  const normalized = (source || "").toLowerCase()
  if (normalized === "paddle") return "paddle"
  if (normalized === "polar") return "polar"
  return "stripe"
}

function mapInvoiceReason(params: {
  commissionAmount: number
  chargeStatus: string | null | undefined
  txStatus: string | null | undefined
  billingReason: string | null | undefined
}): AffiliateInvoiceReason {
  if (
    params.commissionAmount < 0 ||
    (params.chargeStatus || "").toLowerCase() === "refunded" ||
    (params.txStatus || "").toLowerCase() === "refunded"
  ) {
    return "refund"
  }
  const br = (params.billingReason || "").toLowerCase()
  if (br === "subscription_create") return "subscription_create"
  if (br === "subscription_update" || br === "subscription_cycle") {
    return "subscription_update"
  }
  return "one_time"
}

function mapCouponDiscount(raw: any): {
  discountType: ValueType
  discountValue: string
  durationValue: number
  durationUnit: DurationUnit
} {
  const isFixed = (raw?.type || "").toLowerCase() === "fixed"
  const numVal = Number(raw?.value ?? 0)
  const discountValue = Number.isFinite(numVal) ? numVal.toFixed(2) : "0.00"

  const dur = (raw?.duration || "").toLowerCase()
  if (dur === "repeating") {
    const months = Number(raw?.duration_in_months)
    return {
      discountType: isFixed ? "FLAT_FEE" : "PERCENTAGE",
      discountValue,
      durationValue:
        Number.isFinite(months) && months > 0 ? Math.round(months) : 1,
      durationUnit: "month",
    }
  }
  if (dur === "one-time") {
    return {
      discountType: isFixed ? "FLAT_FEE" : "PERCENTAGE",
      discountValue,
      durationValue: 1,
      durationUnit: "month",
    }
  }
  return {
    discountType: isFixed ? "FLAT_FEE" : "PERCENTAGE",
    discountValue,
    durationValue: 10,
    durationUnit: "year",
  }
}

interface ToltListResponse<T> {
  success?: boolean
  message?: string
  data?: T[]
  has_more?: boolean
  next_cursor?: string | null
  prev_cursor?: string | null
}

async function toltFetch<T>(
  apiKey: string,
  path: string,
  searchParams?: URLSearchParams
): Promise<T> {
  const url = new URL(`${TOLT_API_BASE}${path}`)
  if (searchParams) {
    searchParams.forEach((value, key) => url.searchParams.append(key, value))
  }

  let res: Response
  try {
    res = await fetch(url.toString(), {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (err) {
    throw new AppError({
      status: 502,
      error: `Tolt request failed: ${err instanceof Error ? err.message : "Network error"}`,
      toast: "Could not reach Tolt API. Please try again.",
    })
  }

  if (res.status === 401) {
    throw new AppError({
      status: 401,
      error: "Invalid Tolt API key.",
      toast: "Invalid Tolt API key. Please check your key and try again.",
    })
  }

  if (res.status === 403) {
    throw new AppError({
      status: 403,
      error: `Tolt API access denied for ${path}`,
      toast: "Your Tolt API key does not have permission for this resource.",
    })
  }

  if (res.status === 429) {
    throw new AppError({
      status: 429,
      error: "Tolt rate limit reached.",
      toast: "Tolt API rate limit reached. Please wait a moment and retry.",
    })
  }

  if (!res.ok) {
    const bodyText = await res.text().catch(() => "")
    throw new AppError({
      status: res.status,
      error: `Tolt API error (${res.status}) on ${path}: ${bodyText.slice(0, 200)}`,
      toast: `Tolt API returned an error (${res.status}).`,
    })
  }

  return (await res.json()) as T
}

async function fetchAllCursorPages<T>(
  apiKey: string,
  path: string,
  options?: {
    optional?: boolean
    maxPages?: number
    warnings?: MigrationWarning[]
    scope?: MigrationWarning["scope"]
    truncatedMessage?: string
  }
): Promise<T[]> {
  const results: T[] = []
  const maxPages = options?.maxPages ?? MAX_PAGES
  const seenCursors = new Set<string>()
  let cursor: string | null = null
  let page = 0

  while (page < maxPages) {
    const params = new URLSearchParams()
    params.set("limit", String(PAGE_LIMIT))
    params.set("sort", "created_at")
    params.set("order", "asc")
    if (cursor) params.set("starting_after", cursor)

    let payload: ToltListResponse<T>
    try {
      payload = await toltFetch<ToltListResponse<T>>(apiKey, path, params)
    } catch (err) {
      if (
        options?.optional &&
        err instanceof AppError &&
        (err.status === 403 || err.status === 404)
      ) {
        options.warnings?.push({
          scope: options.scope || "campaign",
          message: `Skipped ${path}: not available for this Tolt API key (${err.status}).`,
        })
        return []
      }
      throw err
    }

    const items = Array.isArray(payload?.data) ? payload.data : []
    results.push(...items)
    page += 1

    const nextCursor = payload?.next_cursor ?? null
    if (!payload?.has_more || !nextCursor || items.length === 0) break

    if (seenCursors.has(nextCursor)) break
    seenCursors.add(nextCursor)
    cursor = nextCursor

    if (page === maxPages && payload.has_more && options?.truncatedMessage) {
      options.warnings?.push({
        scope: options.scope || "link",
        message: options.truncatedMessage,
      })
    }
  }

  return results
}

export async function fetchToltData(
  rawApiKey: string,
  fallbackCurrency: Currency = "USD"
): Promise<NormalizedMigrationData> {
  const apiKey = rawApiKey.trim()
  if (!apiKey) {
    throw new AppError({
      status: 400,
      error: "Missing Tolt API key.",
      toast: "Please paste your Tolt API key.",
    })
  }

  const warnings: MigrationWarning[] = []

  // 1. Partners (also validates the Bearer token immediately)
  const rawPartners = await fetchAllCursorPages<any>(apiKey, "/v2/partners")
  const affiliateMap = new Map<string, NormalizedAffiliate>()

  for (const raw of rawPartners) {
    const email = String(raw.email || "")
      .trim()
      .toLowerCase()
    if (!email) {
      warnings.push({
        scope: "affiliate",
        externalId: String(raw.id || ""),
        message: "Skipped a Tolt partner with no email address.",
      })
      continue
    }

    const fullName =
      String(raw.display_name || "").trim() ||
      [raw.first_name, raw.last_name].filter(Boolean).join(" ").trim() ||
      String(raw.company_name || "").trim() ||
      email.split("@")[0] ||
      "Partner"

    affiliateMap.set(String(raw.id), {
      externalId: String(raw.id),
      name: fullName,
      email,
      status: mapPartnerStatus(raw.status),
      paypalEmail: null,
      wiseEmail: null,
      websiteUrl: raw.website_url ? String(raw.website_url) : null,
      onboardingCompleted:
        typeof raw.completed_onboarding === "boolean"
          ? raw.completed_onboarding
          : true,
      campaignExternalId: raw.program_id ? String(raw.program_id) : null,
      createdAt: toSafeDate(raw.created_at),
      links: [],
    })
  }

  if (affiliateMap.size > 0) {
    warnings.push({
      scope: "affiliate",
      message:
        "Tolt's v2 Partners API does not expose payout emails (PayPal/Wise). Migrated partners should add their payout method after signing in.",
    })
  }

  warnings.push({
    scope: "campaign",
    message:
      "Tolt program commission rules are not imported automatically. Please review your commission rate, cookie lifetime, and payout threshold in Settings.",
  })

  // 2. Ordinary links (campaign-managed links are excluded by Tolt's /v2/links endpoint)
  const rawLinks = await fetchAllCursorPages<any>(apiKey, "/v2/links", {
    optional: true,
    warnings,
    scope: "link",
  })

  const linkByExternalId = new Map<string, NormalizedAffiliateLink>()
  for (const l of rawLinks) {
    const token = String(l.value || "").trim()
    const partnerId = l.partner_id ? String(l.partner_id) : ""
    if (!token || !partnerId) continue

    const normalized: NormalizedAffiliateLink = {
      externalId: String(l.id),
      affiliateExternalId: partnerId,
      token,
      url: null,
      visitors: 0,
      leads: 0,
      conversions: 0,
    }
    linkByExternalId.set(normalized.externalId, normalized)
    const aff = affiliateMap.get(partnerId)
    if (aff) aff.links.push(normalized)
  }

  // 3. Clicks (aggregated into per-link visitor counts, capped for serverless safety)
  const rawClicks = await fetchAllCursorPages<any>(apiKey, "/v2/clicks", {
    optional: true,
    maxPages: MAX_CLICK_PAGES,
    warnings,
    scope: "link",
    truncatedMessage: `Tolt click history exceeded ${MAX_CLICK_PAGES * PAGE_LIMIT} records. Only the first ${MAX_CLICK_PAGES * PAGE_LIMIT} clicks were aggregated.`,
  })

  const clickLinkIdByClickId = new Map<string, string>()
  for (const clk of rawClicks) {
    const linkId = clk.link_id ? String(clk.link_id) : null
    if (!linkId) continue
    clickLinkIdByClickId.set(String(clk.id), linkId)
    const link = linkByExternalId.get(linkId)
    if (link) link.visitors += 1
  }

  // 4. Promotion codes (includes real discount type/value!)
  const rawPromos = await fetchAllCursorPages<any>(
    apiKey,
    "/v2/promotion-codes",
    { optional: true, warnings, scope: "coupon" }
  )

  const coupons: NormalizedCoupon[] = rawPromos
    .filter((p) => p?.code && (p?.id || p?.external_id))
    .map((p) => {
      const discount = mapCouponDiscount(p)
      return {
        externalId: String(p.external_id || p.id),
        stripeCouponId: null,
        code: String(p.code).trim(),
        provider: "stripe",
        isActive: p.active !== false,
        affiliateExternalId: p.partner_id ? String(p.partner_id) : null,
        ...discount,
      }
    })

  // 5. Customers -> Referrals
  const rawCustomers = await fetchAllCursorPages<any>(apiKey, "/v2/customers", {
    optional: true,
    warnings,
    scope: "referral",
  })

  const customerById = new Map<string, any>()
  const referrals: NormalizedReferral[] = []

  for (const c of rawCustomers) {
    customerById.set(String(c.id), c)

    const affExtId = c.partner_id ? String(c.partner_id) : null
    const aff = affExtId ? affiliateMap.get(affExtId) : undefined

    const resolvedLinkId =
      (c.link_id ? String(c.link_id) : null) ??
      (c.click_id ? clickLinkIdByClickId.get(String(c.click_id)) ?? null : null)
    const link = resolvedLinkId
      ? linkByExternalId.get(resolvedLinkId) ?? null
      : null

    if (link) {
      link.leads += 1
      if (c.active_at || c.status === "active") link.conversions += 1
    }

    const emailCandidate = c.email
      ? String(c.email).trim().toLowerCase()
      : typeof c.identifier === "string" && c.identifier.includes("@")
        ? c.identifier.trim().toLowerCase()
        : null

    const statusStr = String(c.status || "lead").toLowerCase()
    const isConverted = Boolean(c.active_at) || statusStr === "active"

    referrals.push({
      externalId: String(c.id),
      affiliateExternalId: affExtId,
      affiliateEmail: aff?.email ?? null,
      linkToken: link?.token ?? null,
      signupEmail: emailCandidate,
      customerId: c.customer_id ? String(c.customer_id) : String(c.id),
      state: isConverted ? "conversion" : "lead",
      signedAt: toSafeDate(c.lead_at || c.created_at),
      convertedAt: toOptionalDate(c.active_at),
    })
  }

  // 6. Transactions (lookup map to enrich commissions with billing_reason, subscription_id, source)
  const rawTransactions = await fetchAllCursorPages<any>(
    apiKey,
    "/v2/transactions",
    { optional: true, warnings, scope: "commission" }
  )
  const txById = new Map<string, any>()
  for (const tx of rawTransactions) {
    txById.set(String(tx.id), tx)
  }

  // 7. Commissions
  const rawCommissions = await fetchAllCursorPages<any>(
    apiKey,
    "/v2/commissions",
    { optional: true, warnings, scope: "commission" }
  )

  // Detect duplicate charge_ids across commissions (e.g. split commission or refund reversal)
  // so unique partial index on (paymentProvider, transactionId) never drops valid rows.
  const baseTxIdCounts = new Map<string, number>()
  for (const c of rawCommissions) {
    const tx = c.transaction_id ? txById.get(String(c.transaction_id)) : null
    const baseTxId = c.charge_id
      ? String(c.charge_id)
      : tx?.charge_id
        ? String(tx.charge_id)
        : tx?.id
          ? String(tx.id)
          : null
    if (baseTxId) {
      baseTxIdCounts.set(baseTxId, (baseTxIdCounts.get(baseTxId) ?? 0) + 1)
    }
  }

  const commissions: NormalizedCommission[] = rawCommissions.map((c) => {
    const tx = c.transaction_id ? txById.get(String(c.transaction_id)) : null
    const cust = c.customer_id
      ? customerById.get(String(c.customer_id))
      : null
    const affExtId = c.partner_id
      ? String(c.partner_id)
      : cust?.partner_id
        ? String(cust.partner_id)
        : null
    const aff = affExtId ? affiliateMap.get(affExtId) : undefined

    const resolvedLinkId =
      (cust?.link_id ? String(cust.link_id) : null) ??
      (tx?.click_id
        ? clickLinkIdByClickId.get(String(tx.click_id)) ?? null
        : null) ??
      (cust?.click_id
        ? clickLinkIdByClickId.get(String(cust.click_id)) ?? null
        : null)
    const link = resolvedLinkId
      ? linkByExternalId.get(resolvedLinkId) ?? null
      : null

    const rawCurrency = String(
      c.currency || tx?.currency || fallbackCurrency
    ).toUpperCase()
    const currency = normalizeCurrency(rawCurrency, fallbackCurrency)
    const amount = centsToDecimal(
      c.revenue ?? tx?.amount_excluding_tax ?? tx?.amount ?? 0
    )
    const commissionNumCents = Number(c.amount ?? 0)
    const commission = centsToDecimal(commissionNumCents)

    const baseTxId = c.charge_id
      ? String(c.charge_id)
      : tx?.charge_id
        ? String(tx.charge_id)
        : tx?.id
          ? String(tx.id)
          : null
    const transactionId =
      baseTxId && (baseTxIdCounts.get(baseTxId) ?? 0) === 1
        ? baseTxId
        : `tolt_comm_${c.id}`

    const reason = mapInvoiceReason({
      commissionAmount: commissionNumCents,
      chargeStatus: c.charge_status,
      txStatus: tx?.status,
      billingReason: tx?.metadata?.billing_reason,
    })

    const customerId = cust?.customer_id
      ? String(cust.customer_id)
      : c.customer_id
        ? String(c.customer_id)
        : `tolt_cus_${c.id}`

    const buyerEmail = cust?.email
      ? String(cust.email).trim().toLowerCase()
      : null

    return {
      externalId: String(c.id),
      saleExternalId: tx?.id ? String(tx.id) : null,
      transactionId,
      subscriptionId:
        tx?.metadata?.subscription_id || cust?.subscription_id || null,
      paymentProvider: mapPaymentProvider(tx?.source || c.source),
      customerId,
      buyerEmail,
      affiliateExternalId: affExtId,
      affiliateEmail: aff?.email ?? null,
      linkToken: link?.token ?? null,
      referralExternalId: cust?.id ? String(cust.id) : null,
      amount,
      currency,
      rawAmount: amount,
      rawCurrency,
      commission,
      status: mapCommissionStatus(c.status, c.is_self_referral),
      reason,
      holdUntil: toOptionalDate(c.scheduled_approval_date),
      paidAt: null,
      refundedAt:
        reason === "refund" ? toOptionalDate(c.updated_at || c.created_at) : null,
      createdAt: toSafeDate(tx?.created_at || c.created_at),
    }
  })

  // 8. Payouts
  const rawPayouts = await fetchAllCursorPages<any>(apiKey, "/v2/payouts", {
    optional: true,
    warnings,
    scope: "payout",
  })

  const payouts: NormalizedPayout[] = rawPayouts.map((p) => {
    const affExtId = p.partner_id ? String(p.partner_id) : null
    const aff = affExtId ? affiliateMap.get(affExtId) : undefined
    const rawStatus = String(p.status || "pending").toLowerCase()
    const state: NormalizedPayout["state"] =
      rawStatus === "paid"
        ? "paid"
        : rawStatus === "processing"
          ? "processing"
          : "pending"

    return {
      externalId: String(p.id),
      affiliateExternalId: affExtId,
      affiliateEmail: aff?.email ?? null,
      amount: centsToDecimal(p.amount),
      currency: normalizeCurrency(p.currency, fallbackCurrency),
      state,
      paidAt: toOptionalDate(p.paid_at),
      createdAt: toSafeDate(p.created_at),
    }
  })

  return {
    provider: "tolt",
    campaigns: [],
    affiliates: Array.from(affiliateMap.values()),
    links: Array.from(linkByExternalId.values()),
    coupons,
    referrals,
    commissions,
    payouts,
    warnings,
  }
}
