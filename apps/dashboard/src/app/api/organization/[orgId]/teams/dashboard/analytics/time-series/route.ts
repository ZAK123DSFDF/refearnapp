import { NextResponse } from "next/server"
import { getOrgTimeSeriesByRange } from "@/lib/server/organization/getOrgAnalytics"
import { ExchangeRate } from "@/util/ExchangeRate"
import { handleRoute } from "@/lib/handleRoute"
import { getTeamAuthAction } from "@/lib/server/team/getTeamAuthAction"
import { resolveDateRangeFromParams } from "@/util/dateRange"

export const GET = handleRoute(
  "Get Team Time Series",
  async (req, { orgId }: { orgId: string }) => {
    const { searchParams } = new URL(req.url)
    const range = resolveDateRangeFromParams(searchParams)

    const org = await getTeamAuthAction(orgId)
    const [rows, rate] = await Promise.all([
      getOrgTimeSeriesByRange(orgId, range),
      ExchangeRate(org.currency),
    ])

    const data = rows.map((item) => ({
      ...item,
      amount: item.amount * rate,
      commission: item.commission * rate,
    }))

    return NextResponse.json({ ok: true, data })
  }
)
