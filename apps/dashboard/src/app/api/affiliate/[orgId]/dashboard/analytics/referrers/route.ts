import { NextResponse } from "next/server"
import { handleRoute } from "@/lib/handleRoute"
import { getAffiliateOrganization } from "@/lib/server/affiliate/GetAffiliateOrganization"
import { getAffiliateLinks } from "@/lib/server/affiliate/getAffiliateLinks"
import {
  getAffiliateBreakdownByRange,
  type BreakdownDimension,
} from "@/lib/server/affiliate/getAffiliateAnalytics"
import { resolveDateRangeFromParams } from "@/util/dateRange"

export const GET = handleRoute(
  "Get Affiliate Referrers",
  async (req, { orgId }: { orgId: string }) => {
    const { searchParams } = new URL(req.url)
    const range = resolveDateRangeFromParams(searchParams)
    const rawDim = searchParams.get("dimension")
    const dimension: BreakdownDimension =
      rawDim === "device" || rawDim === "browser" ? rawDim : "referrer"

    const decoded = await getAffiliateOrganization(orgId)
    const { linkIds } = await getAffiliateLinks(decoded)

    if (!linkIds.length) return NextResponse.json({ ok: true, data: [] })

    const data = await getAffiliateBreakdownByRange(linkIds, range, dimension)
    return NextResponse.json({ ok: true, data })
  }
)
