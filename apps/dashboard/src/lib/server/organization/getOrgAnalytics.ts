import { db } from "@/db/drizzle"
import {
  affiliate,
  affiliateClick,
  affiliateInvoice,
  affiliateLink,
  promotionCodes,
  referrals,
} from "@/db/schema"
import { and, eq, gte, inArray, lte, or, sql } from "drizzle-orm"
import { ResolvedDateRange, formatPctDelta } from "@/util/dateRange"

export type BreakdownDimension = "referrer" | "device" | "browser"

export async function getOrgSummaryByRange(
  orgId: string,
  range: ResolvedDateRange
) {
  async function loadPeriod(start: Date, end: Date) {
    const [clickRes, refRes, invRes] = await Promise.all([
      db
        .select({
          clicks:
            sql<number>`coalesce(sum(coalesce(${affiliateClick.clickCount}, 1)), 0)`.mapWith(Number),
        })
        .from(affiliateClick)
        .innerJoin(
          affiliateLink,
          eq(affiliateLink.id, affiliateClick.affiliateLinkId)
        )
        .where(
          and(
            eq(affiliateLink.organizationId, orgId),
            gte(affiliateClick.createdAt, start),
            lte(affiliateClick.createdAt, end)
          )
        ),
      db
        .select({
          totalSignups: sql<number>`count(*)`.mapWith(Number),
          leads:
            sql<number>`count(case when ${referrals.convertedAt} is null then 1 end)`.mapWith(Number),
          paidReferrals:
            sql<number>`count(case when ${referrals.convertedAt} is not null then 1 end)`.mapWith(Number),
        })
        .from(referrals)
        .where(
          and(
            eq(referrals.organizationId, orgId),
            gte(referrals.createdAt, start),
            lte(referrals.createdAt, end)
          )
        ),
      // Both left joins are strictly many-to-one on primary keys (zero fan-out)
      db
        .select({
          sales:
            sql<number>`count(case when ${affiliateInvoice.reason} in ('subscription_create', 'one_time') and ${affiliateInvoice.refundedAt} is null then 1 end)`.mapWith(Number),
          amount:
            sql<number>`coalesce(sum(case when ${affiliateInvoice.refundedAt} is null then ${affiliateInvoice.amount}::numeric else 0 end), 0)`.mapWith(Number),
          commission:
            sql<number>`coalesce(sum(case when ${affiliateInvoice.refundedAt} is null then ${affiliateInvoice.commission}::numeric else 0 end), 0)`.mapWith(Number),
          paid:
            sql<number>`coalesce(sum(case when ${affiliateInvoice.refundedAt} is null then ${affiliateInvoice.paidAmount}::numeric else 0 end), 0)`.mapWith(Number),
          unpaid:
            sql<number>`coalesce(sum(case when ${affiliateInvoice.refundedAt} is null then ${affiliateInvoice.unpaidAmount}::numeric else 0 end), 0)`.mapWith(Number),
          availableUnpaid:
            sql<number>`coalesce(sum(case when ${affiliateInvoice.refundedAt} is null and ${affiliateInvoice.status} not in ('flagged', 'rejected') and (${affiliateInvoice.holdUntil} is null or ${affiliateInvoice.holdUntil} <= now()) then ${affiliateInvoice.unpaidAmount}::numeric else 0 end), 0)`.mapWith(Number),
          heldUnpaid:
            sql<number>`coalesce(sum(case when ${affiliateInvoice.refundedAt} is null and ${affiliateInvoice.status} not in ('flagged', 'rejected') and ${affiliateInvoice.holdUntil} > now() then ${affiliateInvoice.unpaidAmount}::numeric else 0 end), 0)`.mapWith(Number),
          flaggedCount:
            sql<number>`count(case when ${affiliateInvoice.refundedAt} is null and ${affiliateInvoice.status} = 'flagged' then 1 end)`.mapWith(Number),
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
              eq(affiliateLink.organizationId, orgId),
              eq(promotionCodes.organizationId, orgId)
            ),
            gte(affiliateInvoice.createdAt, start),
            lte(affiliateInvoice.createdAt, end)
          )
        ),
    ])

    return {
      visitors: clickRes[0]?.clicks ?? 0,
      signups: refRes[0]?.totalSignups ?? 0,
      leads: refRes[0]?.leads ?? 0,
      paidReferrals: refRes[0]?.paidReferrals ?? 0,
      sales: invRes[0]?.sales ?? 0,
      amount: invRes[0]?.amount ?? 0,
      commission: invRes[0]?.commission ?? 0,
      paid: invRes[0]?.paid ?? 0,
      unpaid: invRes[0]?.unpaid ?? 0,
      availableUnpaid: invRes[0]?.availableUnpaid ?? 0,
      heldUnpaid: invRes[0]?.heldUnpaid ?? 0,
      flaggedCount: invRes[0]?.flaggedCount ?? 0,
    }
  }

  const [affiliateCounts, linkCounts, current, previous] = await Promise.all([
    db
      .select({
        total: sql<number>`count(case when ${affiliate.status} = 'active' then 1 end)`.mapWith(Number),
        pending: sql<number>`count(case when ${affiliate.status} = 'pending' then 1 end)`.mapWith(Number),
      })
      .from(affiliate)
      .where(eq(affiliate.organizationId, orgId)),
    db
      .select({ count: sql<number>`count(*)`.mapWith(Number) })
      .from(affiliateLink)
      .where(eq(affiliateLink.organizationId, orgId)),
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
    totalAffiliates: affiliateCounts[0]?.total ?? 0,
    pendingAffiliates: affiliateCounts[0]?.pending ?? 0,
    totalLinks: linkCounts[0]?.count ?? 0,
    totalVisitors: current.visitors,
    totalSignups: current.signups,
    totalLeads: current.leads,
    totalPaidReferrals: current.paidReferrals,
    clickToSignupRate,
    signupToPaidRate,
    totalSales: current.sales,
    totalAmount: current.amount,
    totalCommission: current.commission,
    totalCommissionPaid: current.paid,
    totalCommissionUnpaid: current.unpaid,
    availableUnpaid: current.availableUnpaid,
    heldUnpaid: current.heldUnpaid,
    flaggedInvoicesCount: current.flaggedCount,
    comparison: {
      revenueChange: formatPctDelta(current.amount, previous.amount),
      commissionChange: formatPctDelta(current.commission, previous.commission),
      visitorsChange: formatPctDelta(current.visitors, previous.visitors),
      signupsChange: formatPctDelta(current.signups, previous.signups),
      salesChange: formatPctDelta(current.sales, previous.sales),
      startDate: range.startKey,
      endDate: range.endKey,
      days: range.days,
    },
  }
}

export async function getOrgTimeSeriesByRange(
  orgId: string,
  range: ResolvedDateRange
) {
  const bucketExpr =
    range.bucket === "week"
      ? sql<string>`to_char(date_trunc('week', created_at), 'YYYY-MM-DD')`
      : sql<string>`to_char(date_trunc('day', created_at), 'YYYY-MM-DD')`

  const [links, promos] = await Promise.all([
    db
      .select({ id: affiliateLink.id })
      .from(affiliateLink)
      .where(eq(affiliateLink.organizationId, orgId)),
    db
      .select({ id: promotionCodes.id })
      .from(promotionCodes)
      .where(eq(promotionCodes.organizationId, orgId)),
  ])

  const linkIds = links.map((l) => l.id)
  const promoIds = promos.map((p) => p.id)

  const [clickRows, refRows, invRows] = await Promise.all([
    linkIds.length
      ? db
          .select({
            bucket: bucketExpr.as("bucket"),
            visitors:
              sql<number>`coalesce(sum(coalesce(${affiliateClick.clickCount}, 1)), 0)`.mapWith(Number),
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
    db
      .select({
        bucket: bucketExpr.as("bucket"),
        signups: sql<number>`count(*)`.mapWith(Number),
      })
      .from(referrals)
      .where(
        and(
          eq(referrals.organizationId, orgId),
          gte(referrals.createdAt, range.start),
          lte(referrals.createdAt, range.end)
        )
      )
      .groupBy(sql`1`),
    linkIds.length || promoIds.length
      ? db
          .select({
            bucket: bucketExpr.as("bucket"),
            sales:
              sql<number>`count(case when ${affiliateInvoice.reason} in ('subscription_create', 'one_time') and ${affiliateInvoice.refundedAt} is null then 1 end)`.mapWith(Number),
            amount:
              sql<number>`coalesce(sum(case when ${affiliateInvoice.refundedAt} is null then ${affiliateInvoice.amount}::numeric else 0 end), 0)`.mapWith(Number),
            commission:
              sql<number>`coalesce(sum(case when ${affiliateInvoice.refundedAt} is null then ${affiliateInvoice.commission}::numeric else 0 end), 0)`.mapWith(Number),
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
      commission: number
    }
  >()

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
    cursor.setUTCDate(cursor.getUTCDate() + (day === 0 ? -6 : 1 - day))
  }

  while (cursor <= range.end) {
    const key = cursor.toISOString().slice(0, 10)
    map.set(key, {
      createdAt: key,
      visitors: 0,
      signups: 0,
      sales: 0,
      amount: 0,
      commission: 0,
    })
    cursor.setUTCDate(cursor.getUTCDate() + stepDays)
  }

  const getOrCreate = (key: string) => {
    let entry = map.get(key)
    if (!entry) {
      entry = {
        createdAt: key,
        visitors: 0,
        signups: 0,
        sales: 0,
        amount: 0,
        commission: 0,
      }
      map.set(key, entry)
    }
    return entry
  }

  for (const row of clickRows) getOrCreate(row.bucket).visitors += row.visitors
  for (const row of refRows) getOrCreate(row.bucket).signups += row.signups
  for (const row of invRows) {
    const entry = getOrCreate(row.bucket)
    entry.sales += row.sales
    entry.amount += row.amount
    entry.commission += row.commission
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

export async function getOrgBreakdownByRange(
  orgId: string,
  range: ResolvedDateRange,
  dimension: BreakdownDimension = "referrer"
) {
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
        sql<number>`coalesce(sum(coalesce(${affiliateClick.clickCount}, 1)), 0)`.mapWith(Number),
    })
    .from(affiliateClick)
    .innerJoin(
      affiliateLink,
      eq(affiliateLink.id, affiliateClick.affiliateLinkId)
    )
    .where(
      and(
        eq(affiliateLink.organizationId, orgId),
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
