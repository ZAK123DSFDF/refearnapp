import { NextResponse } from "next/server"
import { handleRoute } from "@/lib/handleRoute"
import { getAffiliateOrganization } from "@/lib/server/affiliate/GetAffiliateOrganization"
import { getAffiliateSummaryByRange } from "@/lib/server/affiliate/getAffiliateAnalytics"
import { getOrganization } from "@/lib/server/organization/getOrganization"
import { ExchangeRate } from "@/util/ExchangeRate"
import { resolveDateRangeFromParams } from "@/util/dateRange"

export const GET = handleRoute(
  "Get Affiliate KPI Stats",
  async (req, { orgId }: { orgId: string }) => {
    const { searchParams } = new URL(req.url)
    const range = resolveDateRangeFromParams(searchParams)

    const decoded = await getAffiliateOrganization(orgId)
    const [summary, org] = await Promise.all([
      getAffiliateSummaryByRange(decoded.orgId, decoded.id, range),
      getOrganization(decoded.orgId),
    ])
    const rate = await ExchangeRate(org.currency)

    const data = {
      totalLinks: summary.totalLinks,
      totalVisitors: summary.totalVisitors,
      totalSignups: summary.totalSignups,
      totalPaidReferrals: summary.totalPaidReferrals,
      clickToSignupRate: summary.clickToSignupRate,
      signupToPaidRate: summary.signupToPaidRate,
      totalSales: summary.totalSales,
      totalCommission: summary.totalCommission * rate,
      totalCommissionPaid: summary.totalCommissionPaid * rate,
      totalCommissionUnpaid: summary.totalCommissionUnpaid * rate,
      availableUnpaid: summary.availableUnpaid * rate,
      heldUnpaid: summary.heldUnpaid * rate,
      comparison: {
        ...summary.comparison,
        previousCommission: summary.comparison.previousCommission * rate,
      },
      currency: org.currency,
    }

    return NextResponse.json({ ok: true, data: [data] })
  }
)
