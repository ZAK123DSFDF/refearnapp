import { NextResponse } from "next/server"
import { getOrgSummaryByRange } from "@/lib/server/organization/getOrgAnalytics"
import { ExchangeRate } from "@/util/ExchangeRate"
import { handleRoute } from "@/lib/handleRoute"
import { getTeamAuthAction } from "@/lib/server/team/getTeamAuthAction"
import { resolveDateRangeFromParams } from "@/util/dateRange"

export const GET = handleRoute(
  "Get Team KPI",
  async (req, { orgId }: { orgId: string }) => {
    const { searchParams } = new URL(req.url)
    const range = resolveDateRangeFromParams(searchParams)

    const org = await getTeamAuthAction(orgId)
    const [summary, rate] = await Promise.all([
      getOrgSummaryByRange(orgId, range),
      ExchangeRate(org.currency),
    ])

    const data = {
      totalAffiliates: summary.totalAffiliates,
      pendingAffiliates: summary.pendingAffiliates,
      totalLinks: summary.totalLinks,
      totalVisitors: summary.totalVisitors,
      totalSignups: summary.totalSignups,
      totalLeads: summary.totalLeads,
      totalPaidReferrals: summary.totalPaidReferrals,
      clickToSignupRate: summary.clickToSignupRate,
      signupToPaidRate: summary.signupToPaidRate,
      totalSales: summary.totalSales,
      totalCommission: summary.totalCommission * rate,
      totalCommissionPaid: summary.totalCommissionPaid * rate,
      totalCommissionUnpaid: summary.totalCommissionUnpaid * rate,
      availableUnpaid: summary.availableUnpaid * rate,
      heldUnpaid: summary.heldUnpaid * rate,
      flaggedInvoicesCount: summary.flaggedInvoicesCount,
      totalAmount: summary.totalAmount * rate,
      comparison: summary.comparison,
      currency: org.currency,
    }

    return NextResponse.json({ ok: true, data: [data] })
  }
)
