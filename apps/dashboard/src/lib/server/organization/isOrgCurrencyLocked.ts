import "server-only"
import { and, eq, ne, sql } from "drizzle-orm"
import { db } from "@/db/drizzle"
import {
  affiliateInvoice,
  affiliateLink,
  payoutRecord,
  payoutReference,
  promotionCodes,
} from "@/db/schema"

export async function isOrgCurrencyLocked(orgId: string): Promise<boolean> {
  const [hasPayout, hasRef, hasLinkCommission, hasPromoCommission] =
    await Promise.all([
      db
        .select({ one: sql`1` })
        .from(payoutRecord)
        .where(eq(payoutRecord.orgId, orgId))
        .limit(1),
      db
        .select({ one: sql`1` })
        .from(payoutReference)
        .where(eq(payoutReference.orgId, orgId))
        .limit(1),
      db
        .select({ one: sql`1` })
        .from(affiliateInvoice)
        .innerJoin(
          affiliateLink,
          eq(affiliateInvoice.affiliateLinkId, affiliateLink.id)
        )
        .where(
          and(
            eq(affiliateLink.organizationId, orgId),
            ne(affiliateInvoice.commission, "0.00")
          )
        )
        .limit(1),
      db
        .select({ one: sql`1` })
        .from(affiliateInvoice)
        .innerJoin(
          promotionCodes,
          eq(affiliateInvoice.promotionCodeId, promotionCodes.id)
        )
        .where(
          and(
            eq(promotionCodes.organizationId, orgId),
            ne(affiliateInvoice.commission, "0.00")
          )
        )
        .limit(1),
    ])

  return (
    hasPayout.length > 0 ||
    hasRef.length > 0 ||
    hasLinkCommission.length > 0 ||
    hasPromoCommission.length > 0
  )
}
