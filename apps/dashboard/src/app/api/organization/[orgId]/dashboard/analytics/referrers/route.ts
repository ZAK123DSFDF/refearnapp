import { NextResponse } from "next/server"
import { getOrgAuth } from "@/lib/server/organization/GetOrgAuth"
import {
  getOrgBreakdownByRange,
  type BreakdownDimension,
} from "@/lib/server/organization/getOrgAnalytics"
import { handleRoute } from "@/lib/handleRoute"
import { resolveDateRangeFromParams } from "@/util/dateRange"

export const GET = handleRoute(
  "Get Org Referrers",
  async (req, { orgId }: { orgId: string }) => {
    const { searchParams } = new URL(req.url)
    const range = resolveDateRangeFromParams(searchParams)
    const rawDim = searchParams.get("dimension")
    const dimension: BreakdownDimension =
      rawDim === "device" || rawDim === "browser" ? rawDim : "referrer"

    await getOrgAuth(orgId)
    const data = await getOrgBreakdownByRange(orgId, range, dimension)
    return NextResponse.json({ ok: true, data })
  }
)
