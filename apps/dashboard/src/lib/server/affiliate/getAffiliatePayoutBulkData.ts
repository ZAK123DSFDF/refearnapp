import { getAffiliatePayoutBulkAction } from "@/lib/server/affiliate/getAffiliatePayoutBulk"
import { AffiliatePayout } from "@/lib/types/affiliate/affiliateStats"
import { convertedCurrency } from "@/util/ConvertedCurrency"
import { OrderDir } from "@/lib/types/analytics/orderTypes"
import { OrgAuthResult } from "@/lib/types/organization/orgAuth"
import { ActionResult } from "@/lib/types/organization/response"
import { PayoutResult } from "@/lib/types/organization/payoutResult"
import { AppError } from "@/lib/exceptions"
import { PayoutSortKeys } from "@/lib/types/organization/PayoutSortKeys"
import { Currency, PayoutProvider } from "@/db/schema"
import { calculateTremendousExportAmount } from "@/lib/payout/tremendous"

export async function getAffiliatePayoutBulkData(
  mode: "TABLE" | "EXPORT" = "TABLE",
  org: OrgAuthResult,
  orgId: string,
  months: { month: number; year: number }[],
  orderBy?: PayoutSortKeys,
  orderDir?: OrderDir,
  offset?: number,
  email?: string,
  pendingOnly?: boolean,
  provider: PayoutProvider = "tremendous"
): Promise<ActionResult<PayoutResult<AffiliatePayout>>> {
  const PAGE_SIZE = 10
  const isExport = mode === "EXPORT"
  const rows = (await getAffiliatePayoutBulkAction(
    orgId,
    months,
    orderBy === "none" ? undefined : orderBy,
    orderDir,
    isExport ? undefined : PAGE_SIZE + 1,
    isExport ? undefined : ((offset ?? 1) - 1) * PAGE_SIZE,
    email
  )) as AffiliatePayout[]
  const converted = await convertedCurrency<AffiliatePayout>(org.currency, rows)
  if (isExport) {
    const threshold = Number(org.minimumPayoutThreshold ?? 0)
    const isTremendous = provider === "tremendous"
    const currency = org.currency as Currency

    const validRows = converted
      .filter((r) => {
        const eligible = r.eligibleUnpaid ?? 0
        const hasEmail = isTremendous
          ? Boolean(r.tremendousEmail?.trim())
          : Boolean(r.paypalEmail?.trim())
        return eligible > 0 && eligible >= threshold && hasEmail
      })
      .map((r) => {
        const baseEligible = r.eligibleUnpaid ?? 0
        const exportAmount = isTremendous
          ? calculateTremendousExportAmount(
              baseEligible,
              currency,
              org.tremendousFeeMode ?? ("sender_pays" as const)
            )
          : baseEligible
        return {
          ...r,
          // Ensure CSV exports only eligible (and fee-adjusted for Tremendous) amount
          unpaid: exportAmount,
        }
      })

    if (validRows.length === 0) {
      throw new AppError({
        status: 400,
        toast: isTremendous
          ? "No eligible unpaid commissions meet the minimum payout threshold, hold period, and connected Tremendous email requirements"
          : "No eligible unpaid commissions meet the minimum payout threshold, hold period, and PayPal email requirements",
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

  if (pendingOnly) {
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
