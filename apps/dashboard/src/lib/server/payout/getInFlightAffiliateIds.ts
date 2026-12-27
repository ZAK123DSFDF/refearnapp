import "server-only"
import { and, eq, isNull, ne } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { payoutRecord } from "@/db/schema"

/**
 * Affiliates that already have an active (non-failed, not-yet-paid) payout
 * in flight (e.g. awaiting webhook delivery or PayPal Unclaimed).
 */
export async function getInFlightAffiliateIds(
  orgId: string
): Promise<Set<string>> {
  const rows = await db
    .selectDistinct({ affiliateId: payoutRecord.affiliateId })
    .from(payoutRecord)
    .where(
      and(
        eq(payoutRecord.orgId, orgId),
        isNull(payoutRecord.paidAt),
        ne(payoutRecord.verificationStatus, "failed")
      )
    )

  return new Set(rows.map((r) => r.affiliateId))
}
