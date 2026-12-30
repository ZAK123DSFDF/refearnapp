"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format } from "date-fns"
import { Badge } from "@/components/arc/badge/badge"
import { formatCurrency } from "@/util/Formatter"
import { ReferralRow } from "@/lib/types/internal/ReferralRow"

export const AffiliateReferralColumns: ColumnDef<ReferralRow>[] = [
  {
    accessorKey: "signupEmail",
    header: "User email",
    cell: ({ row }) => <span>{row.original.signupEmail}</span>,
  },
  {
    accessorKey: "status",
    header: "Type",
    cell: ({ row }) => (
      <Badge tone={row.original.convertedAt ? "success" : "neutral"} size="sm">
        {row.original.convertedAt ? "Sale" : "Lead"}
      </Badge>
    ),
  },
  {
    accessorKey: "signedAt",
    header: "Date",
    cell: ({ row }) => format(new Date(row.original.signedAt), "MMM dd, yyyy"),
  },
  {
    accessorKey: "commissionEarned",
    header: "Commission",
    cell: ({ row }) => {
      if (!row.original.convertedAt) {
        return <span className="text-muted-foreground">0</span>
      }
      return (
        <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 500 }}>
          {formatCurrency(
            Number(row.original.commissionEarned),
            row.original.currency
          )}
        </span>
      )
    },
  },
]
