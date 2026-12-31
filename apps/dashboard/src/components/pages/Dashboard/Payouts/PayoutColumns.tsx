"use client"

import { ColumnDef } from "@tanstack/react-table"
import { Badge } from "@/components/arc/badge/badge"
import { AffiliatePayout } from "@/lib/types/affiliate/affiliateStats"
import { getCommonAffiliateColumns } from "@/components/ui-custom/CommonColumns"
import type { PayoutProvider } from "@/db/schema"
import styles from "@/components/ui-custom/ui-chunk2.module.css"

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
      header: "Tremendous email",
      cell: ({ row }) => (
        <span
          style={{
            display: "block",
            maxWidth: 220,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            fontSize: "var(--text-sm)",
            color: row.getValue("tremendousEmail")
              ? "var(--foreground)"
              : "var(--text-muted)",
          }}
        >
          {row.getValue("tremendousEmail") || "-"}
        </span>
      ),
    })
  }
  if (enabledProviders.includes("paypal")) {
    providerEmailColumns.push({
      accessorKey: "paypalEmail",
      header: "PayPal email",
      cell: ({ row }) => (
        <span
          style={{
            display: "block",
            maxWidth: 220,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            fontSize: "var(--text-sm)",
            color: row.getValue("paypalEmail")
              ? "var(--foreground)"
              : "var(--text-muted)",
          }}
        >
          {row.getValue("paypalEmail") || "-"}
        </span>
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
          ? "Pending"
          : totalCommission === 0
            ? "No earnings"
            : "Paid"

      return (
        <Badge
          tone={
            status === "Paid"
              ? "success"
              : status === "Pending"
                ? "warning"
                : "neutral"
          }
          size="sm"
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
        header: () => <div style={{ textAlign: "right" }}>Eligible</div>,
        cell: ({ row }) => {
          const currency = row.original.currency || "USD"
          const eligible =
            row.original.eligibleUnpaid ?? row.original.unpaid ?? 0
          const held = row.original.heldUnpaid ?? 0
          const flagged = row.original.flaggedUnpaid ?? 0
          return (
            <div className={styles.eligibleCell}>
              <span className={styles.eligibleAmount}>
                {formatCurrency(eligible, currency)}
              </span>
              {(held > 0 || flagged > 0) && (
                <div className={styles.eligibleMetaRow}>
                  {held > 0 && (
                    <Badge tone="warning" size="sm">
                      Held {formatCurrency(held, currency)}
                    </Badge>
                  )}
                  {flagged > 0 && (
                    <Badge tone="danger" size="sm">
                      Flagged {formatCurrency(flagged, currency)}
                    </Badge>
                  )}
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
