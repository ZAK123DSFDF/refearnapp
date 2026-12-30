import { NextResponse } from "next/server"
import { handleRoute } from "@/lib/handleRoute"
import { getAffiliateOrganization } from "@/lib/server/affiliate/GetAffiliateOrganization"
import { getAffiliateLinksWithRangeStats } from "@/lib/server/affiliate/getAffiliateAnalytics"
import { getOrgCurrencyAffiliate } from "@/lib/server/internal/getOrgCurrencyAffiliate"
import { ExchangeRate } from "@/util/ExchangeRate"
import { resolveDateRangeFromParams } from "@/util/dateRange"

export const GET = handleRoute(
  "Get Affiliate Links with Stats",
  async (req, { orgId }: { orgId: string }) => {
    const { searchParams } = new URL(req.url)
    const range = resolveDateRangeFromParams(searchParams)

    const decoded = await getAffiliateOrganization(orgId)
    const [currency, rows] = await Promise.all([
      getOrgCurrencyAffiliate(orgId),
      getAffiliateLinksWithRangeStats(decoded, range),
    ])
    const rate = await ExchangeRate(currency)

    const data = rows.map((item) => ({
      ...item,
      commission: item.commission * rate,
    }))

    return NextResponse.json({ ok: true, data })
  }
)
