import "server-only"
import { db } from "@/db/drizzle"
import { DurationUnit, ValueType, promotionCodes } from "@/db/schema"
import { getAffiliateLinkRecord } from "@/services/getAffiliateLinkRecord"
import { getOrganizationById } from "@/services/getOrganizationById"
import { getLink } from "@/util/getOrgFromLink"

type OrganizationRecord = NonNullable<
  Awaited<ReturnType<typeof getOrganizationById>>
>
type PromoRecord = typeof promotionCodes.$inferSelect

export type PolarAttribution = {
  promo: PromoRecord | null
  /** affiliateLink id. Null when the sale is attributed through a promo code. */
  linkId: string | null
  affiliateId: string
  commissionType: ValueType
  commissionValue: string
  durationValue: number
  durationUnit: DurationUnit
  email: string | null
  buyerIp: string | null
  organization: OrganizationRecord
}

/** Stripe stores "percentage"/"fixed", Paddle "PERCENTAGE"/"FLAT_FEE". */
export function normalizeCommissionType(value: unknown): ValueType {
  return /percent/i.test(String(value ?? "")) ? "PERCENTAGE" : "FLAT_FEE"
}

export function calcCommission(
  amountUSD: number,
  type: ValueType,
  value: string
): number {
  if (!(amountUSD > 0)) return 0
  const v = parseFloat(value) || 0
  return type === "PERCENTAGE" ? (amountUSD * v) / 100 : v
}

const safeValue = (v: unknown) => {
  const n = parseFloat(String(v ?? "0"))
  return Number.isFinite(n) ? String(n) : "0"
}

type AffiliateMeta = {
  code?: string
  commissionType?: unknown
  commissionValue?: unknown
  email?: string
  buyerIp?: string
  ip?: string
}

// The checkout metadata value is the JSON string stored in the affiliate cookie:
// {"code","commissionType","commissionValue","email"}
function parseAffiliateMetadata(
  metadata: Record<string, unknown> | null | undefined
): AffiliateMeta | null {
  const raw = metadata?.refearnapp_affiliate_code
  if (!raw) return null
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw
    return parsed && typeof parsed === "object"
      ? (parsed as AffiliateMeta)
      : null
  } catch {
    return null
  }
}

/**
 * Works out which affiliate (if any) gets credit for a Polar order/subscription.
 * Order: promo code -> checkout metadata -> earlier invoice of the same subscription.
 * Every path verifies the link/promo belongs to THIS organization.
 */
export async function resolvePolarAttribution(
  orgId: string,
  input: {
    metadata?: Record<string, unknown> | null
    subscriptionMetadata?: Record<string, unknown> | null
    discountId?: string | null
    subscriptionId?: string | null
  }
): Promise<PolarAttribution | null> {
  const organization = await getOrganizationById(orgId)
  if (!organization) return null

  const meta =
    parseAffiliateMetadata(input.metadata) ??
    parseAffiliateMetadata(input.subscriptionMetadata)
  const email = typeof meta?.email === "string" ? meta.email : null
  const buyerIp =
    typeof meta?.buyerIp === "string"
      ? meta.buyerIp
      : typeof meta?.ip === "string"
        ? meta.ip
        : null

  const orgDefaults = {
    commissionType: (organization.commissionType ?? "PERCENTAGE") as ValueType,
    commissionValue: safeValue(organization.commissionValue),
    durationValue: organization.commissionDurationValue ?? 1,
    durationUnit: (organization.commissionDurationUnit ??
      "day") as DurationUnit,
  }

  const fromPromo = (promo: PromoRecord): PolarAttribution | null =>
    promo.affiliateId
      ? {
          promo,
          linkId: null,
          affiliateId: promo.affiliateId,
          commissionType: promo.commissionType,
          commissionValue: safeValue(promo.commissionValue),
          durationValue: promo.commissionDurationValue,
          durationUnit: promo.commissionDurationUnit,
          email,
          buyerIp,
          organization,
        }
      : null

  // 1. Promo code (Polar discount)
  if (input.discountId) {
    const promo = await db.query.promotionCodes.findFirst({
      where: (t, { eq, and }) =>
        and(eq(t.externalId, input.discountId!), eq(t.organizationId, orgId)),
    })
    const result = promo ? fromPromo(promo) : null
    if (result) return result
  }

  // 2. Checkout metadata (the affiliate cookie)
  if (typeof meta?.code === "string" && meta.code) {
    const link = await getAffiliateLinkRecord(meta.code)
    if (link && link.organizationId === orgId) {
      return {
        promo: null,
        linkId: link.id,
        affiliateId: link.affiliateId,
        commissionType:
          meta.commissionType != null
            ? normalizeCommissionType(meta.commissionType)
            : orgDefaults.commissionType,
        commissionValue:
          meta.commissionValue != null
            ? safeValue(meta.commissionValue)
            : orgDefaults.commissionValue,
        durationValue: orgDefaults.durationValue,
        durationUnit: orgDefaults.durationUnit,
        email,
        buyerIp,
        organization,
      }
    }
  }

  // 3. Renewal without metadata: reuse the attribution of the first invoice
  if (input.subscriptionId) {
    const earlier = await db.query.affiliateInvoice.findFirst({
      where: (t, { eq, and, or, isNotNull }) =>
        and(
          eq(t.paymentProvider, "polar"),
          eq(t.subscriptionId, input.subscriptionId!),
          or(isNotNull(t.affiliateLinkId), isNotNull(t.promotionCodeId))
        ),
      orderBy: (t, { asc }) => [asc(t.createdAt)],
    })

    if (earlier?.promotionCodeId) {
      const promo = await db.query.promotionCodes.findFirst({
        where: (t, { eq, and }) =>
          and(eq(t.id, earlier.promotionCodeId!), eq(t.organizationId, orgId)),
      })
      const result = promo ? fromPromo(promo) : null
      if (result) return result
    }

    if (earlier?.affiliateLinkId) {
      const link = await getLink(earlier.affiliateLinkId)
      if (link && link.organizationId === orgId) {
        return {
          promo: null,
          linkId: link.id,
          affiliateId: link.affiliateId,
          ...orgDefaults,
          email,
          buyerIp,
          organization,
        }
      }
    }
  }

  return null
}
