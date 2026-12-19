import "server-only"
import { and, desc, eq, inArray, or } from "drizzle-orm"
import { db } from "@/db/drizzle"
import {
  affiliate,
  affiliateInvoice,
  affiliateLink,
  affiliatePayoutMethod,
  promotionCodes,
} from "@/db/schema"
import { AppError } from "@/lib/exceptions"
import {
  FRAUD_CHECK_LABELS,
  FRAUD_WEIGHTS,
} from "@/lib/server/fraud/constants"
import {
  AffiliateFraudAnalysis,
  FraudCheckKey,
} from "@/lib/types/affiliate/affiliateFraudAnalysis"

export async function getAffiliateFraudAnalysis(
  orgId: string,
  affiliateId: string
): Promise<AffiliateFraudAnalysis> {
  const [aff] = await db
    .select({
      id: affiliate.id,
      name: affiliate.name,
      email: affiliate.email,
      signupIp: affiliate.signupIp,
      status: affiliate.status,
    })
    .from(affiliate)
    .where(and(eq(affiliate.id, affiliateId), eq(affiliate.organizationId, orgId)))
    .limit(1)

  if (!aff) {
    throw new AppError({
      status: 404,
      error: "AFFILIATE_NOT_FOUND",
      toast: "Affiliate not found",
    })
  }

  const [payoutMethod, links, promos] = await Promise.all([
    db.query.affiliatePayoutMethod.findFirst({
      where: and(
        eq(affiliatePayoutMethod.affiliateId, affiliateId),
        eq(affiliatePayoutMethod.isDefault, true)
      ),
      columns: { accountIdentifier: true },
    }),
    db
      .select({ id: affiliateLink.id })
      .from(affiliateLink)
      .where(
        and(
          eq(affiliateLink.affiliateId, affiliateId),
          eq(affiliateLink.organizationId, orgId)
        )
      ),
    db
      .select({ id: promotionCodes.id })
      .from(promotionCodes)
      .where(
        and(
          eq(promotionCodes.affiliateId, affiliateId),
          eq(promotionCodes.organizationId, orgId)
        )
      ),
  ])

  const linkIds = links.map((l) => l.id)
  const promoIds = promos.map((p) => p.id)

  const invoices =
    linkIds.length > 0 || promoIds.length > 0
      ? await db
          .select()
          .from(affiliateInvoice)
          .where(
            or(
              linkIds.length > 0
                ? inArray(affiliateInvoice.affiliateLinkId, linkIds)
                : undefined,
              promoIds.length > 0
                ? inArray(affiliateInvoice.promotionCodeId, promoIds)
                : undefined
            )
          )
          .orderBy(desc(affiliateInvoice.createdAt))
      : []

  const now = new Date()
  const totalInvoices = invoices.length
  let scoreSum = 0
  let overallScore = 0
  let flaggedCount = 0
  let pendingCount = 0
  let approvedCount = 0
  let rejectedCount = 0
  let paidCount = 0
  let heldCount = 0

  const checkCounts: Record<FraudCheckKey, number> = {
    self_referral_email: 0,
    high_velocity: 0,
    ip_match: 0,
  }

  for (const inv of invoices) {
    const score = inv.suspicionScore ?? 0
    scoreSum += score
    if (score > overallScore) overallScore = score

    if (inv.status === "flagged") flaggedCount++
    else if (inv.status === "pending") pendingCount++
    else if (inv.status === "approved") approvedCount++
    else if (inv.status === "rejected") rejectedCount++
    else if (inv.status === "paid") paidCount++

    if (
      !inv.refundedAt &&
      Number(inv.unpaidAmount) > 0 &&
      inv.status !== "flagged" &&
      inv.status !== "rejected" &&
      inv.holdUntil &&
      inv.holdUntil > now
    ) {
      heldCount++
    }

    const reasons = inv.suspicionReasons ?? []
    for (const key of Object.keys(checkCounts) as FraudCheckKey[]) {
      if (reasons.includes(key)) {
        checkCounts[key]++
      }
    }
  }

  const checks = (Object.keys(FRAUD_WEIGHTS) as FraudCheckKey[]).map((key) => ({
    key,
    label: FRAUD_CHECK_LABELS[key],
    weight: FRAUD_WEIGHTS[key],
    triggeredCount: checkCounts[key],
    percentage:
      totalInvoices > 0
        ? Math.round((checkCounts[key] / totalInvoices) * 100)
        : 0,
  }))

  return {
    affiliate: {
      ...aff,
      paypalEmail: payoutMethod?.accountIdentifier ?? null,
    },
    summary: {
      overallScore,
      avgScore: totalInvoices > 0 ? Math.round(scoreSum / totalInvoices) : 0,
      totalInvoices,
      flaggedCount,
      pendingCount,
      approvedCount,
      rejectedCount,
      paidCount,
      heldCount,
    },
    checks,
    invoices: invoices.map((inv) => ({
      id: inv.id,
      paymentProvider: inv.paymentProvider,
      transactionId: inv.transactionId,
      customerId: inv.customerId,
      amount: Number(inv.amount),
      commission: Number(inv.commission),
      paidAmount: Number(inv.paidAmount),
      unpaidAmount: Number(inv.unpaidAmount),
      reason: inv.reason,
      status: inv.status,
      suspicionScore: inv.suspicionScore ?? 0,
      suspicionReasons: inv.suspicionReasons ?? [],
      buyerEmail: inv.buyerEmail,
      buyerIp: inv.buyerIp,
      holdUntil: inv.holdUntil ? inv.holdUntil.toISOString() : null,
      refundedAt: inv.refundedAt ? inv.refundedAt.toISOString() : null,
      createdAt: inv.createdAt.toISOString(),
    })),
  }
}
