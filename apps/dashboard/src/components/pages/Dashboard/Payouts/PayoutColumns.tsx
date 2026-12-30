"use client"

import { ColumnDef } from "@tanstack/react-table"
import { Badge } from "@/components/arc/badge/badge"
import { AffiliatePayout } from "@/lib/types/affiliate/affiliateStats"
import { getCommonAffiliateColumns } from "@/components/ui-custom/CommonColumns"
import type { PayoutProvider } from "@/db/schema"

export type PayoutTableView = "payouts" | "eligibility" | "history"

const formatCurrency = (value: number, currency: string = "USD") =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(value)

export const PayoutColumns = (
  onAnalyzeClick?: (id: string) => void,
  viewMode: PayoutTableView = "payouts",
  enabledProviders: PayoutProvider[] = ["tremendous"]
): ColumnDef<AffiliatePayout>[] => {
  const commonAffiliateColumns = getCommonAffiliateColumns(
    undefined,
    onAnalyzeClick
  )

  const providerEmailColumns: ColumnDef<AffiliatePayout>[] = []
  if (enabledProviders.includes("tremendous")) {
    providerEmailColumns.push({
      accessorKey: "tremendousEmail",
      header: "Tremendous Email",
      cell: ({ row }) => (
        <div className="lowercase text-sm whitespace-nowrap truncate max-w-[220px]">
          {row.getValue("tremendousEmail") || "-"}
        </div>
      ),
    })
  }
  if (enabledProviders.includes("paypal")) {
    providerEmailColumns.push({
      accessorKey: "paypalEmail",
      header: "PayPal Email",
      cell: ({ row }) => (
        <div className="lowercase text-sm whitespace-nowrap truncate max-w-[220px]">
          {row.getValue("paypalEmail") || "-"}
        </div>
      ),
    })
  }

  const statusColumn: ColumnDef<AffiliatePayout> = {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const unpaid = row.original.unpaid
      const totalCommission = row.original.commission

      const status =
        unpaid > 0
          ? "pending"
          : totalCommission === 0
            ? "no earnings"
            : "paid"

      return (
        <Badge
          tone={
            status === "paid"
              ? "success"
              : status === "pending"
                ? "warning"
                : "neutral"
          }
          size="sm"
          className="capitalize whitespace-nowrap"
        >
          {status}
        </Badge>
      )
    },
  }

  if (viewMode === "eligibility") {
    return [
      commonAffiliateColumns.email,
      ...providerEmailColumns,
      commonAffiliateColumns.unpaid,
      {
        id: "eligibleUnpaid",
        header: () => <div className="text-right">Eligible</div>,
        cell: ({ row }) => {
          const currency = row.original.currency || "USD"
          const eligible =
            row.original.eligibleUnpaid ?? row.original.unpaid ?? 0
          const held = row.original.heldUnpaid ?? 0
          const flagged = row.original.flaggedUnpaid ?? 0
          return (
            <div className="text-right whitespace-nowrap">
              <div className="font-semibold text-emerald-700">
                {formatCurrency(eligible, currency)}
              </div>
              {(held > 0 || flagged > 0) && (
                <div className="text-[11px] text-slate-500">
                  {held > 0 ? `Held: ${formatCurrency(held, currency)}` : ""}
                  {held > 0 && flagged > 0 ? " • " : ""}
                  {flagged > 0 ? (
                    <span className="text-red-600">
                      Flagged: {formatCurrency(flagged, currency)}
                    </span>
                  ) : null}
                </div>
              )}
            </div>
          )
        },
      },
      commonAffiliateColumns.riskScore,
      commonAffiliateColumns.analysis,
      statusColumn,
    ]
  }

  return [
    commonAffiliateColumns.email,
    ...providerEmailColumns,
    commonAffiliateColumns.links,
    commonAffiliateColumns.visitors,
    commonAffiliateColumns.sales,
    commonAffiliateColumns.commission,
    commonAffiliateColumns.paid,
    commonAffiliateColumns.unpaid,
    statusColumn,
  ]
}
