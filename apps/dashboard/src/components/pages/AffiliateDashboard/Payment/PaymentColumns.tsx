"use client"

import React, { useMemo } from "react"
import { ColumnDef } from "@tanstack/react-table"
import { useAtomValue } from "jotai"
import { Badge } from "@/components/arc/badge/badge"
import { useToday } from "@/components/arc/lib/use-today"
import { AffiliatePaymentRow } from "@/lib/types/affiliate/affiliatePaymentRow"
import { tableCustomizationAtom } from "@/store/DashboardCustomizationAtom"

function formatAmount(raw: unknown, currency: string) {
  const amount = parseFloat(String(raw ?? 0))
  const safe = Number.isFinite(amount) ? amount : 0
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(safe)
}

export const usePaymentColumns = (
  affiliate: boolean
): ColumnDef<AffiliatePaymentRow>[] => {
  const dashboardTable = useAtomValue(tableCustomizationAtom)
  const today = useToday()

  return useMemo(
    () => [
      {
        accessorKey: "month",
        header: () => (
          <span
            style={{
              color:
                (affiliate && dashboardTable.tableHeaderTextColor) || undefined,
            }}
          >
            Month
          </span>
        ),
        cell: ({ row }) => (
          <span
            style={{
              fontVariantNumeric: "tabular-nums",
              color:
                (affiliate && dashboardTable.tableRowTertiaryTextColor) ||
                undefined,
            }}
          >
            {row.getValue("month")}
          </span>
        ),
      },
      {
        accessorKey: "totalCommission",
        header: () => (
          <span
            style={{
              color:
                (affiliate && dashboardTable.tableHeaderTextColor) || undefined,
            }}
          >
            Total commission
          </span>
        ),
        cell: ({ row }) => (
          <span
            style={{
              fontWeight: 500,
              fontVariantNumeric: "tabular-nums",
              color:
                (affiliate && dashboardTable.tableRowPrimaryTextColor) ||
                undefined,
            }}
          >
            {formatAmount(
              row.getValue("totalCommission"),
              row.original.currency || "USD"
            )}
          </span>
        ),
      },
      {
        accessorKey: "paidCommission",
        header: () => (
          <span
            style={{
              color:
                (affiliate && dashboardTable.tableHeaderTextColor) || undefined,
            }}
          >
            Paid commission
          </span>
        ),
        cell: ({ row }) => (
          <span
            style={{
              fontWeight: 500,
              fontVariantNumeric: "tabular-nums",
              color:
                (affiliate && dashboardTable.tableRowPrimaryTextColor) ||
                undefined,
            }}
          >
            {formatAmount(
              row.getValue("paidCommission"),
              row.original.currency || "USD"
            )}
          </span>
        ),
      },
      {
        accessorKey: "unpaidCommission",
        header: () => (
          <span
            style={{
              color:
                (affiliate && dashboardTable.tableHeaderTextColor) || undefined,
            }}
          >
            Unpaid commission
          </span>
        ),
        cell: ({ row }) => (
          <span
            style={{
              fontWeight: 500,
              fontVariantNumeric: "tabular-nums",
              color:
                (affiliate && dashboardTable.tableRowPrimaryTextColor) ||
                undefined,
            }}
          >
            {formatAmount(
              row.getValue("unpaidCommission"),
              row.original.currency || "USD"
            )}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: () => (
          <span
            style={{
              color:
                (affiliate && dashboardTable.tableHeaderTextColor) || undefined,
            }}
          >
            Status
          </span>
        ),
        cell: ({ row }) => {
          const unpaid = parseFloat(String(row.getValue("unpaidCommission") ?? 0))
          const monthStr = String(row.getValue("month") ?? "")
          const [year, month] = monthStr.split("-").map(Number)

          let status: "Paid" | "Pending" | "Overdue" = "Paid"
          let tone: "success" | "warning" | "danger" = "success"
          let textColor =
            (affiliate && dashboardTable.tableRowBadgePaidTextColor) ||
            undefined
          let backgroundColor =
            (affiliate && dashboardTable.tableRowBadgePaidBackgroundColor) ||
            undefined

          if (unpaid > 0) {
            if (!today) {
              status = "Pending"
              tone = "warning"
              textColor =
                (affiliate && dashboardTable.tableRowBadgePendingTextColor) ||
                undefined
              backgroundColor =
                (affiliate &&
                  dashboardTable.tableRowBadgePendingBackgroundColor) ||
                undefined
            } else {
              const currentYear = today.getFullYear()
              const currentMonth = today.getMonth() + 1
              const isSameMonth = year === currentYear && month === currentMonth

              if (isSameMonth) {
                status = "Pending"
                tone = "warning"
                textColor =
                  (affiliate && dashboardTable.tableRowBadgePendingTextColor) ||
                  undefined
                backgroundColor =
                  (affiliate &&
                    dashboardTable.tableRowBadgePendingBackgroundColor) ||
                  undefined
              } else if (
                year < currentYear ||
                (year === currentYear && month < currentMonth)
              ) {
                status = "Overdue"
                tone = "danger"
                textColor =
                  (affiliate && dashboardTable.tableRowBadgeOverDueTextColor) ||
                  undefined
                backgroundColor =
                  (affiliate &&
                    dashboardTable.tableRowBadgeOverDueBackgroundColor) ||
                  undefined
              }
            }
          }

          return (
            <Badge
              tone={tone}
              size="sm"
              style={
                textColor || backgroundColor
                  ? {
                      color: textColor,
                      backgroundColor,
                      borderColor: backgroundColor,
                    }
                  : undefined
              }
            >
              {status}
            </Badge>
          )
        },
      },
    ],
    [affiliate, dashboardTable, today]
  )
}
