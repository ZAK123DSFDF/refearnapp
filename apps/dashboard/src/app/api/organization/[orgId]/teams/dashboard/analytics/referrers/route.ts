import { NextResponse } from "next/server"
import { getTeamAuthAction } from "@/lib/server/team/getTeamAuthAction"
import {
  getOrgBreakdownByRange,
  type BreakdownDimension,
} from "@/lib/server/organization/getOrgAnalytics"
import { handleRoute } from "@/lib/handleRoute"
import { resolveDateRangeFromParams } from "@/util/dateRange"

export const GET = handleRoute(
  "Get Team Referrers",
  async (req, { orgId }: { orgId: string }) => {
    const { searchParams } = new URL(req.url)
    const range = resolveDateRangeFromParams(searchParams)
    const rawDim = searchParams.get("dimension")
    const dimension: BreakdownDimension =
      rawDim === "device" || rawDim === "browser" ? rawDim : "referrer"

    await getTeamAuthAction(orgId)
    const data = await getOrgBreakdownByRange(orgId, range, dimension)
    return NextResponse.json({ ok: true, data })
  }
)
