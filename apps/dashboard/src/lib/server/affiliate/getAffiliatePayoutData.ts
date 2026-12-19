import { getAffiliatePayoutAction } from "@/lib/server/affiliate/getAffiliatePayout"
import { AffiliatePayout } from "@/lib/types/affiliate/affiliateStats"
import { convertedCurrency } from "@/util/ConvertedCurrency"
import { OrderDir } from "@/lib/types/analytics/orderTypes"
import { PayoutResult } from "@/lib/types/organization/payoutResult"
import { ActionResult } from "@/lib/types/organization/response"
import { OrgAuthResult } from "@/lib/types/organization/orgAuth"
import { AppError } from "@/lib/exceptions"
import { PayoutSortKeys } from "@/lib/types/organization/PayoutSortKeys"

export async function getAffiliatePayoutData(
  mode: "TABLE" | "EXPORT" = "TABLE",
  org: OrgAuthResult,
  orgId: string,
  year?: number,
  month?: number,
  orderBy?: PayoutSortKeys,
  orderDir?: OrderDir,
  offset?: number,
  email?: string,
  pendingOnly?: boolean
): Promise<ActionResult<PayoutResult<AffiliatePayout>>> {
  const PAGE_SIZE = 10
  const isExport = mode === "EXPORT"
  const rows = (await getAffiliatePayoutAction(
    orgId,
    year,
    month,
    orderBy === "none" ? undefined : orderBy,
    orderDir,
    isExport ? undefined : PAGE_SIZE + 1,
    isExport ? undefined : ((offset ?? 1) - 1) * PAGE_SIZE,
    email
  )) as AffiliatePayout[]
  const converted = await convertedCurrency<AffiliatePayout>(org.currency, rows)
  if (isExport) {
    const threshold = Number(org.minimumPayoutThreshold ?? 0)
    const validRows = converted
      .filter((r) => {
        const eligible = r.eligibleUnpaid ?? 0
        return eligible > 0 && eligible >= threshold && r.paypalEmail?.trim()
      })
      .map((r) => ({
        ...r,
        // Ensure CSV generation exports only eligible amount
        unpaid: r.eligibleUnpaid ?? 0,
      }))

    if (validRows.length === 0) {
      throw new AppError({
        status: 400,
        toast:
          "No eligible unpaid commissions meet the minimum payout threshold, hold period, and PayPal email requirements",
      })
    }

    return {
      ok: true,
      data: {
        mode: "EXPORT",
        rows: validRows,
      },
    }
  }
  let tableRows = converted
  if (!isExport && pendingOnly) {
    tableRows = tableRows.filter((r) => r.unpaid > 0)
  }
  return {
    ok: true,
    data: {
      mode: "TABLE",
      rows: tableRows.slice(0, PAGE_SIZE),
      hasNext: tableRows.length > PAGE_SIZE,
    },
  }
}
