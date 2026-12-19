import "server-only"
import { db } from "@/db/drizzle"
import { DurationUnit, ValueType, promotionCodes } from "@/db/schema"
import { getAffiliateLinkRecord } from "@/services/getAffiliateLinkRecord"
import { getOrganizationById } from "@/services/getOrganizationById"
import { getLink } from "@/util/getOrgFromLink"
import { normalizeCommissionType } from "@/lib/server/polar/resolvePolarAttribution"

type OrganizationRecord = NonNullable<
  Awaited<ReturnType<typeof getOrganizationById>>
>
type PromoRecord = typeof promotionCodes.$inferSelect

export type PaddleAttribution = {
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

// custom_data.refearnapp_affiliate_code is the JSON string of the affiliate cookie
function parseAffiliateMeta(
  customData: Record<string, unknown> | null | undefined
): AffiliateMeta | null {
  const raw = customData?.refearnapp_affiliate_code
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
 * Which affiliate (if any) gets credit for a Paddle transaction / subscription.
 * Order: promo code -> custom_data cookie -> earlier invoice of the same subscription.
 * Every path verifies that the promo / link belongs to THIS organization.
 */
export async function resolvePaddleAttribution(
  orgId: string,
  input: {
    customData?: Record<string, unknown> | null
    discountId?: string | null
    subscriptionId?: string | null
  }
): Promise<PaddleAttribution | null> {
  const organization = await getOrganizationById(orgId)
  if (!organization) return null

  const meta = parseAffiliateMeta(input.customData)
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

  const fromPromo = (promo: PromoRecord): PaddleAttribution | null =>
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

  // 1. Promo code (Paddle discount)
  if (input.discountId) {
    const promo = await db.query.promotionCodes.findFirst({
      where: (t, { eq, and }) =>
        and(eq(t.externalId, input.discountId!), eq(t.organizationId, orgId)),
    })
    const result = promo ? fromPromo(promo) : null
    if (result) return result
  }

  // 2. The affiliate cookie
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

  // 3. No custom_data (renewal, credit, trial end): reuse the first invoice's attribution
  if (input.subscriptionId) {
    const earlier = await db.query.affiliateInvoice.findFirst({
      where: (t, { eq, and, or, isNotNull }) =>
        and(
          eq(t.paymentProvider, "paddle"),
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
