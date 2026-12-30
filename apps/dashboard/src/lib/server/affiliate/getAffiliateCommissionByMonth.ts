import { db } from "@/db/drizzle"
import { and, desc, eq, isNull, or, sql } from "drizzle-orm"
import { affiliateInvoice, affiliateLink, promotionCodes } from "@/db/schema"

export async function getAffiliateCommissionByMonthAction(
  decoded: { id: string; orgId: string },
  targetYear?: number
) {
  return db
    .select({
      month: sql<string>`to_char(${affiliateInvoice.createdAt}, 'YYYY-MM')`,
      totalCommission: sql<number>`
        coalesce(sum(CASE WHEN ${affiliateInvoice.refundedAt} IS NULL THEN ${affiliateInvoice.commission}::numeric ELSE 0 END), 0)
      `.mapWith(Number),
      paidCommission: sql<number>`
        coalesce(sum(CASE WHEN ${affiliateInvoice.refundedAt} IS NULL THEN ${affiliateInvoice.paidAmount}::numeric ELSE 0 END), 0)
      `.mapWith(Number),
      unpaidCommission: sql<number>`
        coalesce(sum(CASE WHEN ${affiliateInvoice.refundedAt} IS NULL THEN ${affiliateInvoice.unpaidAmount}::numeric ELSE 0 END), 0)
      `.mapWith(Number),
    })
    .from(affiliateInvoice)
    .leftJoin(
      affiliateLink,
      eq(affiliateInvoice.affiliateLinkId, affiliateLink.id)
    )
    .leftJoin(
      promotionCodes,
      eq(affiliateInvoice.promotionCodeId, promotionCodes.id)
    )
    .where(
      and(
        sql`extract(year from ${affiliateInvoice.createdAt}) = ${targetYear}`,
        or(
          and(
            eq(affiliateLink.organizationId, decoded.orgId),
            eq(affiliateLink.affiliateId, decoded.id)
          ),
          and(
            eq(promotionCodes.organizationId, decoded.orgId),
            eq(promotionCodes.affiliateId, decoded.id)
          )
        ),
        isNull(affiliateInvoice.refundedAt)
      )
    )
    .groupBy(sql`to_char(${affiliateInvoice.createdAt}, 'YYYY-MM')`)
    .orderBy(desc(sql`to_char(${affiliateInvoice.createdAt}, 'YYYY-MM')`))
}
