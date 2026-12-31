"use client"

import { ColumnDef } from "@tanstack/react-table"
import { Badge } from "@/components/arc/badge/badge"
import { formatCurrency } from "@/util/Formatter"
import { ReferralRow } from "@/lib/types/internal/ReferralRow"

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

export const OrgReferralColumns: ColumnDef<ReferralRow>[] = [
  {
    accessorKey: "signupEmail",
    header: "User email",
    cell: ({ row }) => (
      <span style={{ fontWeight: 500 }}>{row.original.signupEmail}</span>
    ),
  },
  {
    accessorKey: "affiliateName",
    header: "Referrer",
    cell: ({ row }) =>
      row.original.affiliateName || (
        <span style={{ color: "var(--text-muted)" }}>Direct</span>
      ),
  },
  {
    accessorKey: "status",
    header: "Type",
    cell: ({ row }) =>
      row.original.convertedAt ? (
        <Badge tone="success" size="sm">
          Sale
        </Badge>
      ) : (
        <Badge tone="neutral" size="sm">
          Lead
        </Badge>
      ),
  },
  {
    accessorKey: "signedAt",
    header: "Date",
    cell: ({ row }) => {
      const date = new Date(row.original.signedAt)
      return (
        <span style={{ fontVariantNumeric: "tabular-nums" }}>
          {Number.isNaN(date.getTime())
            ? String(row.original.signedAt)
            : dateFormatter.format(date)}
        </span>
      )
    },
  },
  {
    accessorKey: "commissionEarned",
    header: "Commission",
    cell: ({ row }) => {
      if (!row.original.convertedAt) {
        return <span style={{ color: "var(--text-muted)" }}>-</span>
      }
      return (
        <span style={{ fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>
          {formatCurrency(
            Number(row.original.commissionEarned),
            row.original.currency
          )}
        </span>
      )
    },
  },
]
