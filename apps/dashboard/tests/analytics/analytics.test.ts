import { describe, it, expect } from "vitest"
import { addDays } from "date-fns"
import { db } from "@/db/drizzle"
import {
  affiliateClick,
  affiliateInvoice,
  referrals,
  websiteDomain,
} from "@/db/schema"
import { resolveDateRangeFromParams, formatPctDelta } from "@/util/dateRange"
import {
  getOrgBreakdownByRange,
  getOrgSummaryByRange,
  getOrgTimeSeriesByRange,
} from "@/lib/server/organization/getOrgAnalytics"
import {
  getAffiliateBreakdownByRange,
  getAffiliateLinksWithRangeStats,
  getAffiliateSummaryByRange,
  getAffiliateTimeSeriesByRange,
} from "@/lib/server/affiliate/getAffiliateAnalytics"
import { getAffiliateCommissionByMonthAction } from "@/lib/server/affiliate/getAffiliateCommissionByMonth"
import {
  createAffiliate,
  createLink,
  createPromo,
  createTestOrg,
  newId,
} from "../helpers/factories"

const makeRange = (startDate: string, endDate: string) =>
  resolveDateRangeFromParams(new URLSearchParams({ startDate, endDate }))

describe("analytics queries: zero fan-out, invariants, boundaries & isolation", () => {
  it("counts multi-link, promo-only, and dual-attributed invoices exactly once with matching time-series & monthly sums", async () => {
    const { org } = await createTestOrg()
    const aff = await createAffiliate(org.id)
    const link1 = await createLink(org.id, aff.id)
    const link2 = await createLink(org.id, aff.id)
    const promo = await createPromo(org.id, {
      externalId: newId("promo"),
      affiliateId: aff.id,
      provider: "paddle",
    })

    const pastHold = addDays(new Date(), -10)
    const futureHold = addDays(new Date(), 20)

    // Batched clicks across 2 links + multiple dimensions
    await db.insert(affiliateClick).values([
      {
        affiliateLinkId: link1.id,
        clickCount: 3,
        referrer: "x.com",
        deviceType: "desktop",
        browser: "Chrome",
        createdAt: new Date("2026-03-02T10:00:00.000Z"),
      },
      {
        affiliateLinkId: link2.id,
        clickCount: 2,
        referrer: "unknown",
        deviceType: "mobile",
        browser: "Safari",
        createdAt: new Date("2026-03-10T10:00:00.000Z"),
      },
    ])

    // 1 unconverted lead (link1) + 1 converted sale (promo only)
    await db.insert(referrals).values([
      {
        organizationId: org.id,
        affiliateId: aff.id,
        affiliateLinkId: link1.id,
        signupEmail: "lead@example.com",
        convertedAt: null,
        createdAt: new Date("2026-03-03T12:00:00.000Z"),
      },
      {
        organizationId: org.id,
        affiliateId: aff.id,
        promotionCodeId: promo.id,
        signupEmail: "converted@example.com",
        convertedAt: new Date("2026-03-06T12:00:00.000Z"),
        createdAt: new Date("2026-03-05T12:00:00.000Z"),
      },
    ])

    await db.insert(affiliateInvoice).values([
      // Link-only, eligible unpaid ($50 comm on $100 sale)
      {
        paymentProvider: "stripe",
        customerId: "c_link1",
        amount: "100.00",
        currency: "USD",
        commission: "50.00",
        paidAmount: "0.00",
        unpaidAmount: "50.00",
        affiliateLinkId: link1.id,
        reason: "one_time",
        status: "pending",
        holdUntil: pastHold,
        createdAt: new Date("2026-03-04T09:00:00.000Z"),
      },
      // Promo-only, held unpaid ($40 comm on $80 sale)
      {
        paymentProvider: "paddle",
        customerId: "c_promo",
        amount: "80.00",
        currency: "USD",
        commission: "40.00",
        paidAmount: "0.00",
        unpaidAmount: "40.00",
        promotionCodeId: promo.id,
        reason: "subscription_create",
        status: "pending",
        holdUntil: futureHold,
        createdAt: new Date("2026-03-08T09:00:00.000Z"),
      },
      // Dual-attributed (BOTH link2 AND promo), paid ($30 comm on $60 sale) — MUST count ONCE
      {
        paymentProvider: "polar",
        customerId: "c_dual",
        amount: "60.00",
        currency: "USD",
        commission: "30.00",
        paidAmount: "30.00",
        unpaidAmount: "0.00",
        affiliateLinkId: link2.id,
        promotionCodeId: promo.id,
        reason: "one_time",
        status: "paid",
        holdUntil: pastHold,
        createdAt: new Date("2026-03-12T09:00:00.000Z"),
      },
      // Flagged invoice ($25 comm on $50 sale) — counted in total unpaid, excluded from availableUnpaid & heldUnpaid
      {
        paymentProvider: "stripe",
        customerId: "c_flagged",
        amount: "50.00",
        currency: "USD",
        commission: "25.00",
        paidAmount: "0.00",
        unpaidAmount: "25.00",
        affiliateLinkId: link1.id,
        reason: "one_time",
        status: "flagged",
        holdUntil: pastHold,
        createdAt: new Date("2026-03-15T09:00:00.000Z"),
      },
      // Refunded invoice — MUST be excluded from every revenue/commission/sales total
      {
        paymentProvider: "stripe",
        customerId: "c_refund",
        amount: "999.00",
        currency: "USD",
        commission: "500.00",
        paidAmount: "0.00",
        unpaidAmount: "500.00",
        affiliateLinkId: link1.id,
        reason: "one_time",
        status: "pending",
        holdUntil: pastHold,
        refundedAt: new Date("2026-03-16T09:00:00.000Z"),
        createdAt: new Date("2026-03-14T09:00:00.000Z"),
      },
    ])

    const range = makeRange("2026-03-01", "2026-03-31")

    // Expected non-refunded totals:
    // amount = 100 + 80 + 60 + 50 = 290
    // commission = 50 + 40 + 30 + 25 = 145
    // paid = 30 | unpaid = 115 | available = 50 | held = 40 | flagged = 1
    // clicks = 3 + 2 = 5 | signups = 2 | sales = 4
    const orgSummary = await getOrgSummaryByRange(org.id, range)
    expect(orgSummary).toMatchObject({
      totalAffiliates: 1,
      totalLinks: 2,
      totalVisitors: 5,
      totalSignups: 2,
      totalLeads: 1,
      totalPaidReferrals: 1,
      totalSales: 4,
      totalAmount: 290,
      totalCommission: 145,
      totalCommissionPaid: 30,
      totalCommissionUnpaid: 115,
      availableUnpaid: 50,
      heldUnpaid: 40,
      flaggedInvoicesCount: 1,
    })

    const affSummary = await getAffiliateSummaryByRange(org.id, aff.id, range)
    expect(affSummary).toMatchObject({
      totalLinks: 2,
      totalVisitors: 5,
      totalSignups: 2,
      totalPaidReferrals: 1,
      totalSales: 4,
      totalCommission: 145,
      totalCommissionPaid: 30,
      totalCommissionUnpaid: 115,
      availableUnpaid: 50,
      heldUnpaid: 40,
    })

    // Time-series sum invariants
    const orgSeries = await getOrgTimeSeriesByRange(org.id, range)
    expect(orgSeries.reduce((s, r) => s + r.amount, 0)).toBe(orgSummary.totalAmount)
    expect(orgSeries.reduce((s, r) => s + r.commission, 0)).toBe(orgSummary.totalCommission)
    expect(orgSeries.reduce((s, r) => s + r.visitors, 0)).toBe(orgSummary.totalVisitors)
    expect(orgSeries.reduce((s, r) => s + r.signups, 0)).toBe(orgSummary.totalSignups)
    expect(orgSeries.reduce((s, r) => s + r.sales, 0)).toBe(orgSummary.totalSales)

    const affSeries = await getAffiliateTimeSeriesByRange(
      [link1.id, link2.id],
      [promo.id],
      range
    )
    expect(affSeries.reduce((s, r) => s + r.amount, 0)).toBe(affSummary.totalCommission)
    expect(affSeries.reduce((s, r) => s + r.visitors, 0)).toBe(affSummary.totalVisitors)
    expect(affSeries.reduce((s, r) => s + r.signups, 0)).toBe(affSummary.totalSignups)

    // Monthly statement MUST return exactly 1 row for 2026-03 despite 2 links + promo
    const monthly = await getAffiliateCommissionByMonthAction(
      { id: aff.id, orgId: org.id },
      2026
    )
    expect(monthly).toHaveLength(1)
    expect(monthly[0]).toMatchObject({
      month: "2026-03",
      totalCommission: 145,
      paidCommission: 30,
      unpaidCommission: 115,
    })

    // Breakdown uses summed clickCount and maps "unknown" → "Direct"
    const byReferrer = await getOrgBreakdownByRange(org.id, range, "referrer")
    expect(byReferrer).toEqual([
      { referrer: "x.com", clicks: 3 },
      { referrer: "Direct", clicks: 2 },
    ])
    const byDevice = await getAffiliateBreakdownByRange(
      [link1.id, link2.id],
      range,
      "device"
    )
    expect(byDevice).toEqual([
      { referrer: "desktop", clicks: 3 },
      { referrer: "mobile", clicks: 2 },
    ])
    const byBrowser = await getAffiliateBreakdownByRange(
      [link1.id, link2.id],
      range,
      "browser"
    )
    expect(byBrowser).toEqual([
      { referrer: "Chrome", clicks: 3 },
      { referrer: "Safari", clicks: 2 },
    ])
  })

  it("enforces exact UTC day boundaries and computes accurate previous-period deltas", async () => {
    const { org } = await createTestOrg()
    const aff = await createAffiliate(org.id)
    const link = await createLink(org.id, aff.id)

    await db.insert(affiliateInvoice).values([
      // Previous period (2026-02-27..2026-02-28): $100 revenue
      {
        paymentProvider: "stripe",
        customerId: "prev_end",
        amount: "100.00",
        currency: "USD",
        commission: "50.00",
        paidAmount: "0.00",
        unpaidAmount: "50.00",
        affiliateLinkId: link.id,
        reason: "one_time",
        status: "pending",
        createdAt: new Date("2026-02-28T23:59:59.999Z"),
      },
      // Current period start boundary (2026-03-01..2026-03-02): $150 total revenue (+50%)
      {
        paymentProvider: "stripe",
        customerId: "curr_start",
        amount: "100.00",
        currency: "USD",
        commission: "50.00",
        paidAmount: "0.00",
        unpaidAmount: "50.00",
        affiliateLinkId: link.id,
        reason: "one_time",
        status: "pending",
        createdAt: new Date("2026-03-01T00:00:00.000Z"),
      },
      {
        paymentProvider: "stripe",
        customerId: "curr_end",
        amount: "50.00",
        currency: "USD",
        commission: "25.00",
        paidAmount: "0.00",
        unpaidAmount: "25.00",
        affiliateLinkId: link.id,
        reason: "one_time",
        status: "pending",
        createdAt: new Date("2026-03-02T23:59:59.999Z"),
      },
      // Just outside current period end boundary — MUST be excluded
      {
        paymentProvider: "stripe",
        customerId: "after_end",
        amount: "500.00",
        currency: "USD",
        commission: "250.00",
        paidAmount: "0.00",
        unpaidAmount: "250.00",
        affiliateLinkId: link.id,
        reason: "one_time",
        status: "pending",
        createdAt: new Date("2026-03-03T00:00:00.000Z"),
      },
    ])

    const range = makeRange("2026-03-01", "2026-03-02")
    const summary = await getOrgSummaryByRange(org.id, range)

    expect(summary.totalAmount).toBe(150)
    expect(summary.totalCommission).toBe(75)
    expect(summary.totalSales).toBe(2)
    expect(summary.comparison.revenueChange).toBe("+50%")
    expect(summary.comparison.commissionChange).toBe("+50%")
    expect(summary.comparison.salesChange).toBe("+100%")

    expect(formatPctDelta(0, 0)).toBeUndefined()
    expect(formatPctDelta(25, 0)).toBe("New")
    expect(formatPctDelta(50, 100)).toBe("-50%")
  })

  it("isolates data across organizations and affiliates", async () => {
    const { org: orgA } = await createTestOrg()
    const { org: orgB } = await createTestOrg()
    const affA1 = await createAffiliate(orgA.id)
    const affA2 = await createAffiliate(orgA.id)
    const affB = await createAffiliate(orgB.id)
    const linkA1 = await createLink(orgA.id, affA1.id)
    const linkA2 = await createLink(orgA.id, affA2.id)
    const linkB = await createLink(orgB.id, affB.id)

    const when = new Date("2026-03-10T12:00:00.000Z")
    await db.insert(affiliateClick).values([
      { affiliateLinkId: linkA1.id, clickCount: 4, referrer: "a1.test", createdAt: when },
      { affiliateLinkId: linkA2.id, clickCount: 7, referrer: "a2.test", createdAt: when },
      { affiliateLinkId: linkB.id, clickCount: 9, referrer: "b.test", createdAt: when },
    ])

    const range = makeRange("2026-03-01", "2026-03-31")
    const orgASummary = await getOrgSummaryByRange(orgA.id, range)
    expect(orgASummary.totalVisitors).toBe(11)

    const affA1Summary = await getAffiliateSummaryByRange(orgA.id, affA1.id, range)
    expect(affA1Summary.totalVisitors).toBe(4)

    const orgBDomain = await getOrgBreakdownByRange(orgB.id, range, "referrer")
    expect(orgBDomain).toEqual([{ referrer: "b.test", clicks: 9 }])
  })

  it("does not duplicate affiliate link rows even if two active primary domains exist", async () => {
    const { org } = await createTestOrg()
    const aff = await createAffiliate(org.id)
    const link = await createLink(org.id, aff.id)

    await db.insert(websiteDomain).values([
      {
        orgId: org.id,
        domainName: `${newId("d1")}.example.com`,
        type: "DEFAULT",
        isPrimary: true,
        isActive: true,
        isVerified: true,
        dnsStatus: "Verified",
      },
      {
        orgId: org.id,
        domainName: `${newId("d2")}.example.com`,
        type: "CUSTOM_DOMAIN",
        isPrimary: true,
        isActive: true,
        isVerified: true,
        dnsStatus: "Verified",
      },
    ])

    await db.insert(affiliateInvoice).values({
      paymentProvider: "stripe",
      customerId: "c_dom",
      amount: "100.00",
      currency: "USD",
      commission: "50.00",
      paidAmount: "0.00",
      unpaidAmount: "50.00",
      affiliateLinkId: link.id,
      reason: "one_time",
      status: "pending",
      createdAt: new Date("2026-03-10T12:00:00.000Z"),
    })

    const range = makeRange("2026-03-01", "2026-03-31")
    const rows = await getAffiliateLinksWithRangeStats(
      { id: aff.id, orgId: org.id },
      range
    )

    expect(rows).toHaveLength(1)
    expect(rows[0].commission).toBe(50)
  })
})
