import { db } from "@/db/drizzle"
import {
  affiliateClick,
  affiliateInvoice,
  affiliateLink,
  organization,
  promotionCodes,
  referrals,
  websiteDomain,
} from "@/db/schema"
import { and, eq, gte, inArray, lte, or, sql } from "drizzle-orm"
import { buildAffiliateReferralUrl } from "@/lib/constants/brandedLinks"
import { ResolvedDateRange, formatPctDelta } from "@/util/dateRange"

export type BreakdownDimension = "referrer" | "device" | "browser"

export async function getAffiliateSummaryByRange(
  orgId: string,
  affiliateId: string,
  range: ResolvedDateRange
) {
  async function loadPeriod(start: Date, end: Date) {
    const [clickRes, refRes, invRes] = await Promise.all([
      db
        .select({
          clicks:
            sql<number>`coalesce(sum(coalesce(${affiliateClick.clickCount}, 1)), 0)`.mapWith(
              Number
            ),
        })
        .from(affiliateClick)
        .innerJoin(
          affiliateLink,
          eq(affiliateLink.id, affiliateClick.affiliateLinkId)
        )
        .where(
          and(
            eq(affiliateLink.affiliateId, affiliateId),
            eq(affiliateLink.organizationId, orgId),
            gte(affiliateClick.createdAt, start),
            lte(affiliateClick.createdAt, end)
          )
        ),
      db
        .select({
          totalSignups: sql<number>`count(*)`.mapWith(Number),
          leads:
            sql<number>`count(case when ${referrals.convertedAt} is null then 1 end)`.mapWith(
              Number
            ),
          paidReferrals:
            sql<number>`count(case when ${referrals.convertedAt} is not null then 1 end)`.mapWith(
              Number
            ),
        })
        .from(referrals)
        .where(
          and(
            eq(referrals.affiliateId, affiliateId),
            eq(referrals.organizationId, orgId),
            gte(referrals.createdAt, start),
            lte(referrals.createdAt, end)
          )
        ),
      db
        .select({
          sales:
            sql<number>`count(case when ${affiliateInvoice.reason} in ('subscription_create', 'one_time') and ${affiliateInvoice.refundedAt} is null then 1 end)`.mapWith(
              Number
            ),
          commission:
            sql<number>`coalesce(sum(case when ${affiliateInvoice.refundedAt} is null then ${affiliateInvoice.commission}::numeric else 0 end), 0)`.mapWith(
              Number
            ),
          paid:
            sql<number>`coalesce(sum(case when ${affiliateInvoice.refundedAt} is null then ${affiliateInvoice.paidAmount}::numeric else 0 end), 0)`.mapWith(
              Number
            ),
          unpaid:
            sql<number>`coalesce(sum(case when ${affiliateInvoice.refundedAt} is null then ${affiliateInvoice.unpaidAmount}::numeric else 0 end), 0)`.mapWith(
              Number
            ),
          availableUnpaid:
            sql<number>`coalesce(sum(case when ${affiliateInvoice.refundedAt} is null and ${affiliateInvoice.status} not in ('flagged', 'rejected') and (${affiliateInvoice.holdUntil} is null or ${affiliateInvoice.holdUntil} <= now()) then ${affiliateInvoice.unpaidAmount}::numeric else 0 end), 0)`.mapWith(
              Number
            ),
          heldUnpaid:
            sql<number>`coalesce(sum(case when ${affiliateInvoice.refundedAt} is null and ${affiliateInvoice.status} not in ('flagged', 'rejected') and ${affiliateInvoice.holdUntil} > now() then ${affiliateInvoice.unpaidAmount}::numeric else 0 end), 0)`.mapWith(
              Number
            ),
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
            or(
              and(
                eq(affiliateLink.affiliateId, affiliateId),
                eq(affiliateLink.organizationId, orgId)
              ),
              and(
                eq(promotionCodes.affiliateId, affiliateId),
                eq(promotionCodes.organizationId, orgId)
              )
            ),
            gte(affiliateInvoice.createdAt, start),
            lte(affiliateInvoice.createdAt, end)
          )
        ),
    ])

    const visitors = clickRes[0]?.clicks ?? 0
    const signups = refRes[0]?.totalSignups ?? 0
    const leads = refRes[0]?.leads ?? 0
    const paidReferrals = refRes[0]?.paidReferrals ?? 0
    const sales = invRes[0]?.sales ?? 0
    const commission = invRes[0]?.commission ?? 0
    const paid = invRes[0]?.paid ?? 0
    const unpaid = invRes[0]?.unpaid ?? 0
    const availableUnpaid = invRes[0]?.availableUnpaid ?? 0
    const heldUnpaid = invRes[0]?.heldUnpaid ?? 0

    return {
      visitors,
      signups,
      leads,
      paidReferrals,
      sales,
      commission,
      paid,
      unpaid,
      availableUnpaid,
      heldUnpaid,
    }
  }

  const [totalLinksRow, current, previous] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)`.mapWith(Number) })
      .from(affiliateLink)
      .where(
        and(
          eq(affiliateLink.affiliateId, affiliateId),
          eq(affiliateLink.organizationId, orgId)
        )
      ),
    loadPeriod(range.start, range.end),
    loadPeriod(range.prevStart, range.prevEnd),
  ])

  const clickToSignupRate =
    current.visitors > 0
      ? Number(((current.signups / current.visitors) * 100).toFixed(2))
      : 0
  const signupToPaidRate =
    current.signups > 0
      ? Number(((current.paidReferrals / current.signups) * 100).toFixed(2))
      : 0

  return {
    totalLinks: totalLinksRow[0]?.count ?? 0,
    totalVisitors: current.visitors,
    totalSignups: current.signups,
    totalLeads: current.leads,
    totalPaidReferrals: current.paidReferrals,
    clickToSignupRate,
    signupToPaidRate,
    totalSales: current.sales,
    totalCommission: current.commission,
    totalCommissionPaid: current.paid,
    totalCommissionUnpaid: current.unpaid,
    availableUnpaid: current.availableUnpaid,
    heldUnpaid: current.heldUnpaid,
    comparison: {
      commissionChange: formatPctDelta(
        current.commission,
        previous.commission
      ),
      visitorsChange: formatPctDelta(current.visitors, previous.visitors),
      signupsChange: formatPctDelta(current.signups, previous.signups),
      salesChange: formatPctDelta(current.sales, previous.sales),
      previousCommission: previous.commission,
      previousVisitors: previous.visitors,
      startDate: range.startKey,
      endDate: range.endKey,
      days: range.days,
    },
  }
}

export async function getAffiliateTimeSeriesByRange(
  linkIds: string[],
  promoIds: string[],
  range: ResolvedDateRange
) {
  if (!linkIds.length && !promoIds.length) return []

  const bucketExpr =
    range.bucket === "week"
      ? sql<string>`to_char(date_trunc('week', created_at), 'YYYY-MM-DD')`
      : sql<string>`to_char(date_trunc('day', created_at), 'YYYY-MM-DD')`

  const [clickRows, refRows, invRows] = await Promise.all([
    linkIds.length
      ? db
          .select({
            bucket: bucketExpr.as("bucket"),
            visitors:
              sql<number>`coalesce(sum(coalesce(${affiliateClick.clickCount}, 1)), 0)`.mapWith(
                Number
              ),
          })
          .from(affiliateClick)
          .where(
            and(
              inArray(affiliateClick.affiliateLinkId, linkIds),
              gte(affiliateClick.createdAt, range.start),
              lte(affiliateClick.createdAt, range.end)
            )
          )
          .groupBy(sql`1`)
      : Promise.resolve([]),
    linkIds.length || promoIds.length
      ? db
          .select({
            bucket: bucketExpr.as("bucket"),
            signups: sql<number>`count(*)`.mapWith(Number),
          })
          .from(referrals)
          .where(
            and(
              or(
                linkIds.length
                  ? inArray(referrals.affiliateLinkId, linkIds)
                  : undefined,
                promoIds.length
                  ? inArray(referrals.promotionCodeId, promoIds)
                  : undefined
              ),
              gte(referrals.createdAt, range.start),
              lte(referrals.createdAt, range.end)
            )
          )
          .groupBy(sql`1`)
      : Promise.resolve([]),
    linkIds.length || promoIds.length
      ? db
          .select({
            bucket: bucketExpr.as("bucket"),
            sales:
              sql<number>`count(case when ${affiliateInvoice.reason} in ('subscription_create', 'one_time') and ${affiliateInvoice.refundedAt} is null then 1 end)`.mapWith(
                Number
              ),
            amount:
              sql<number>`coalesce(sum(case when ${affiliateInvoice.refundedAt} is null then ${affiliateInvoice.commission}::numeric else 0 end), 0)`.mapWith(
                Number
              ),
          })
          .from(affiliateInvoice)
          .where(
            and(
              or(
                linkIds.length
                  ? inArray(affiliateInvoice.affiliateLinkId, linkIds)
                  : undefined,
                promoIds.length
                  ? inArray(affiliateInvoice.promotionCodeId, promoIds)
                  : undefined
              ),
              gte(affiliateInvoice.createdAt, range.start),
              lte(affiliateInvoice.createdAt, range.end)
            )
          )
          .groupBy(sql`1`)
      : Promise.resolve([]),
  ])

  const map = new Map<
    string,
    {
      createdAt: string
      visitors: number
      signups: number
      sales: number
      amount: number
    }
  >()

  // Pre-fill calendar buckets so trend lines stay smooth with zero missing days
  const cursor = new Date(
    Date.UTC(
      range.start.getUTCFullYear(),
      range.start.getUTCMonth(),
      range.start.getUTCDate()
    )
  )
  const stepDays = range.bucket === "week" ? 7 : 1
  if (range.bucket === "week") {
    const day = cursor.getUTCDay()
    const diff = day === 0 ? -6 : 1 - day
    cursor.setUTCDate(cursor.getUTCDate() + diff)
  }

  while (cursor <= range.end) {
    const key = cursor.toISOString().slice(0, 10)
    map.set(key, {
      createdAt: key,
      visitors: 0,
      signups: 0,
      sales: 0,
      amount: 0,
    })
    cursor.setUTCDate(cursor.getUTCDate() + stepDays)
  }

  for (const row of clickRows) {
    const entry = map.get(row.bucket) ?? {
      createdAt: row.bucket,
      visitors: 0,
      signups: 0,
      sales: 0,
      amount: 0,
    }
    entry.visitors += row.visitors
    map.set(row.bucket, entry)
  }
  for (const row of refRows) {
    const entry = map.get(row.bucket) ?? {
      createdAt: row.bucket,
      visitors: 0,
      signups: 0,
      sales: 0,
      amount: 0,
    }
    entry.signups += row.signups
    map.set(row.bucket, entry)
  }
  for (const row of invRows) {
    const entry = map.get(row.bucket) ?? {
      createdAt: row.bucket,
      visitors: 0,
      signups: 0,
      sales: 0,
      amount: 0,
    }
    entry.sales += row.sales
    entry.amount += row.amount
    map.set(row.bucket, entry)
  }

  return Array.from(map.values())
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((item) => ({
      ...item,
      clickToSignupRate:
        item.visitors > 0
          ? Number(((item.signups / item.visitors) * 100).toFixed(2))
          : 0,
      signupToPaidRate:
        item.signups > 0
          ? Number(((item.sales / item.signups) * 100).toFixed(2))
          : 0,
    }))
}

export async function getAffiliateBreakdownByRange(
  linkIds: string[],
  range: ResolvedDateRange,
  dimension: BreakdownDimension = "referrer"
) {
  if (!linkIds.length) return []

  const columnExpr =
    dimension === "device"
      ? sql<string>`coalesce(nullif(trim(${affiliateClick.deviceType}), ''), 'Unknown')`
      : dimension === "browser"
        ? sql<string>`coalesce(nullif(trim(${affiliateClick.browser}), ''), 'Unknown')`
        : sql<string>`coalesce(nullif(trim(${affiliateClick.referrer}), ''), 'Direct')`

  const rows = await db
    .select({
      referrer: columnExpr.as("referrer"),
      clicks:
        sql<number>`coalesce(sum(coalesce(${affiliateClick.clickCount}, 1)), 0)`.mapWith(
          Number
        ),
    })
    .from(affiliateClick)
    .where(
      and(
        inArray(affiliateClick.affiliateLinkId, linkIds),
        gte(affiliateClick.createdAt, range.start),
        lte(affiliateClick.createdAt, range.end)
      )
    )
    .groupBy(columnExpr)
    .orderBy(
      sql`coalesce(sum(coalesce(${affiliateClick.clickCount}, 1)), 0) desc`
    )

  return rows.map((row) => ({
    referrer: row.referrer === "unknown" ? "Direct" : row.referrer,
    clicks: row.clicks,
  }))
}

export async function getAffiliateLinksWithRangeStats(
  decoded: { id: string; orgId: string },
  range: ResolvedDateRange
) {
  const clicksSq = db
    .select({
      linkId: affiliateClick.affiliateLinkId,
      clicks:
        sql<number>`coalesce(sum(coalesce(${affiliateClick.clickCount}, 1)), 0)`.as(
          "clicks"
        ),
    })
    .from(affiliateClick)
    .where(
      and(
        gte(affiliateClick.createdAt, range.start),
        lte(affiliateClick.createdAt, range.end)
      )
    )
    .groupBy(affiliateClick.affiliateLinkId)
    .as("clicks_sq")

  const referralsSq = db
    .select({
      linkId: referrals.affiliateLinkId,
      signups:
        sql<number>`count(case when ${referrals.convertedAt} is null then 1 end)`.as(
          "signups"
        ),
      paidReferrals:
        sql<number>`count(case when ${referrals.convertedAt} is not null then 1 end)`.as(
          "paid_referrals"
        ),
    })
    .from(referrals)
    .where(
      and(
        eq(referrals.organizationId, decoded.orgId),
        gte(referrals.createdAt, range.start),
        lte(referrals.createdAt, range.end)
      )
    )
    .groupBy(referrals.affiliateLinkId)
    .as("referrals_sq")

  const invoicesSq = db
    .select({
      linkId: affiliateInvoice.affiliateLinkId,
      salesCount:
        sql<number>`count(case when ${affiliateInvoice.reason} in ('subscription_create', 'one_time') and ${affiliateInvoice.refundedAt} is null then 1 end)`.as(
          "sales_count"
        ),
      totalComm:
        sql<number>`sum(case when ${affiliateInvoice.refundedAt} is null then ${affiliateInvoice.commission}::numeric else 0 end)`.as(
          "total_comm"
        ),
    })
    .from(affiliateInvoice)
    .where(
      and(
        gte(affiliateInvoice.createdAt, range.start),
        lte(affiliateInvoice.createdAt, range.end)
      )
    )
    .groupBy(affiliateInvoice.affiliateLinkId)
    .as("invoices_sq")

  const primaryDomainRow = await db
    .select({ domainName: websiteDomain.domainName })
    .from(websiteDomain)
    .where(
      and(
        eq(websiteDomain.orgId, decoded.orgId),
        eq(websiteDomain.isPrimary, true),
        eq(websiteDomain.isActive, true)
      )
    )
    .limit(1)
  const primaryDomain = primaryDomainRow[0]?.domainName ?? null

  const rows = await db
    .select({
      id: affiliateLink.id,
      createdAt: affiliateLink.createdAt,
      clicks: sql<number>`coalesce(${clicksSq.clicks}, 0)`.mapWith(Number),
      signups: sql<number>`coalesce(${referralsSq.signups}, 0)`.mapWith(Number),
      paidReferrals:
        sql<number>`coalesce(${referralsSq.paidReferrals}, 0)`.mapWith(Number),
      sales: sql<number>`coalesce(${invoicesSq.salesCount}, 0)`.mapWith(Number),
      commission: sql<number>`coalesce(${invoicesSq.totalComm}, 0)`.mapWith(
        Number
      ),
      clickToSignupRate: sql<number>`
        coalesce(round((${referralsSq.signups}::numeric / nullif(${clicksSq.clicks}, 0)::numeric) * 100, 2), 0)
      `.mapWith(Number),
      signupToPaidRate: sql<number>`
        coalesce(round((${referralsSq.paidReferrals}::numeric / nullif(${referralsSq.signups}, 0)::numeric) * 100, 2), 0)
      `.mapWith(Number),
      websiteUrl: organization.websiteUrl,
      referralParam: organization.referralParam,
      brandedLinksEnabled: organization.brandedLinksEnabled,
      brandedLinkPrefix: organization.brandedLinkPrefix,
    })
    .from(affiliateLink)
    .innerJoin(organization, eq(organization.id, affiliateLink.organizationId))
    .leftJoin(clicksSq, eq(clicksSq.linkId, affiliateLink.id))
    .leftJoin(referralsSq, eq(referralsSq.linkId, affiliateLink.id))
    .leftJoin(invoicesSq, eq(invoicesSq.linkId, affiliateLink.id))
    .where(
      and(
        eq(affiliateLink.affiliateId, decoded.id),
        eq(affiliateLink.organizationId, decoded.orgId)
      )
    )

  return rows.map(
    ({
      websiteUrl,
      referralParam,
      brandedLinksEnabled,
      brandedLinkPrefix,
      ...rest
    }) => ({
      ...rest,
      fullUrl: buildAffiliateReferralUrl({
        websiteUrl,
        referralParam,
        code: rest.id,
        brandedLinksEnabled,
        brandedLinkPrefix,
        primaryDomain,
      }),
    })
  )
}
