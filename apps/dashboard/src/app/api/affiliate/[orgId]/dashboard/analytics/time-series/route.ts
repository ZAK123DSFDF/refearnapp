import { NextResponse } from "next/server"
import { handleRoute } from "@/lib/handleRoute"
import { getAffiliateOrganization } from "@/lib/server/affiliate/GetAffiliateOrganization"
import { getOrgCurrencyAffiliate } from "@/lib/server/internal/getOrgCurrencyAffiliate"
import { getAffiliateLinks } from "@/lib/server/affiliate/getAffiliateLinks"
import { getAffiliateTimeSeriesByRange } from "@/lib/server/affiliate/getAffiliateAnalytics"
import { ExchangeRate } from "@/util/ExchangeRate"
import { resolveDateRangeFromParams } from "@/util/dateRange"

export const GET = handleRoute(
  "Get Affiliate Time Series",
  async (req, { orgId }: { orgId: string }) => {
    const { searchParams } = new URL(req.url)
    const range = resolveDateRangeFromParams(searchParams)

    const decoded = await getAffiliateOrganization(orgId)
    const [currency, { linkIds, promoIds }] = await Promise.all([
      getOrgCurrencyAffiliate(orgId),
      getAffiliateLinks(decoded),
    ])
    const rate = await ExchangeRate(currency)

    if (!linkIds.length && !promoIds.length) {
      return NextResponse.json({ ok: true, data: [] })
    }

    const rawData = await getAffiliateTimeSeriesByRange(
      linkIds,
      promoIds,
      range
    )
    const data = rawData.map((item) => ({
      ...item,
      amount: item.amount * rate,
    }))

    return NextResponse.json({ ok: true, data })
  }
)
