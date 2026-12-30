"use client"

import { ColumnDef } from "@tanstack/react-table"
import { Copy, Info } from "lucide-react"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { formatCurrency } from "@/util/Formatter"
import { AffiliateCouponData } from "@/lib/types/affiliate/affiliateCouponData"

export const affiliateCouponColumns = (
  onDetails: (coupon: AffiliateCouponData) => void,
  showCustomToast: any,
  showNotification: boolean = true
): ColumnDef<AffiliateCouponData>[] => [
  {
    accessorKey: "code",
    header: "Coupon code",
    cell: ({ row }) => {
      const code = row.original.code
      const handleCopy = () => {
        navigator.clipboard.writeText(code)
        showCustomToast({
          type: "success",
          title: "Copied",
          description: `Code ${code} copied to clipboard.`,
          affiliate: true,
        })
      }
      return (
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <Badge tone="info" size="md">
            {code}
          </Badge>
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            aria-label={`Copy code ${code}`}
            onClick={handleCopy}
          >
            <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>
      )
    },
  },
  {
    accessorKey: "discountValue",
    header: "Customer discount",
    cell: ({ row }) => {
      const { discountValue, discountType, currency } = row.original
      const isFlat = discountType === "FLAT_FEE"
      return (
        <span style={{ fontVariantNumeric: "tabular-nums" }}>
          {isFlat
            ? `${formatCurrency(Number(discountValue), currency)} off`
            : `${discountValue}% off`}
        </span>
      )
    },
  },
  {
    accessorKey: "commissionValue",
    header: "Your reward",
    cell: ({ row }) => {
      const { commissionValue, commissionType, currency } = row.original
      const isFlat = commissionType === "FLAT_FEE"
      return (
        <Badge tone="success" size="sm">
          {isFlat
            ? formatCurrency(Number(commissionValue), currency)
            : `${commissionValue}%`}
        </Badge>
      )
    },
  },
  {
    id: "actions",
    header: "Actions",
    cell: ({ row }) => {
      const isNew = !row.original.isSeenByAffiliate && showNotification
      return (
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onDetails(row.original)}
          >
            <Info size={14} strokeWidth={1.75} aria-hidden="true" />
            Details
          </Button>
          {isNew && (
            <Badge tone="danger" size="sm">
              New
            </Badge>
          )}
        </div>
      )
    },
  },
]
