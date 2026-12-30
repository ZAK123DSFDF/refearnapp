"use client"

import { ColumnDef } from "@tanstack/react-table"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { UserPlus, Settings, Clock, Mail } from "lucide-react"
import { PromotionCodeType } from "@/lib/types/organization/promotion"
import { formatCurrency } from "@/util/Formatter"

// Extended type to include the currency passed from the backend
type PromotionCodeWithCurrency = PromotionCodeType & { currency?: string }

export const PromotionCodesColumns = (
  onAssign: (code: PromotionCodeWithCurrency) => void,
  isGlobalLoading?: boolean,
  selectedId?: string | null
): ColumnDef<PromotionCodeWithCurrency>[] => [
  {
    accessorKey: "code",
    header: "Coupon Code",
    cell: ({ row }) => (
      <span className="font-mono font-semibold text-blue-600">
        {row.original.code}
      </span>
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => (
      <Badge
        tone={row.original.status === "active" ? "success" : "neutral"}
        size="sm"
        className="capitalize"
      >
        {row.original.status}
      </Badge>
    ),
  },
  {
    accessorKey: "discountValue",
    header: "Discount",
    cell: ({ row }) => {
      const { discountValue, discountType, currency } = row.original
      const isFlat = discountType === "FLAT_FEE"

      return (
        <span className="font-medium tabular-nums">
          {isFlat
            ? formatCurrency(Number(discountValue), currency)
            : `${discountValue}%`}
        </span>
      )
    },
  },
  {
    accessorKey: "commissionValue",
    header: "Affiliate Commission",
    cell: ({ row }) => {
      const { affiliateName, commissionValue, commissionType, currency } =
        row.original
      if (!affiliateName || !commissionValue)
        return <span className="text-muted-foreground">-</span>

      return (
        <span className="font-medium text-emerald-600 tabular-nums">
          {commissionType === "FLAT_FEE"
            ? formatCurrency(Number(commissionValue), currency)
            : `${commissionValue}%`}
        </span>
      )
    },
  },
  {
    accessorKey: "commissionDurationValue",
    header: "Duration",
    cell: ({ row }) => {
      const { affiliateName, commissionDurationValue, commissionDurationUnit } =
        row.original
      if (!affiliateName || commissionDurationValue === null)
        return <span className="text-muted-foreground">-</span>

      return (
        <div className="flex items-center gap-1.5 text-sm">
          <Clock className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="capitalize">
            {commissionDurationValue} {commissionDurationUnit}
            {Number(commissionDurationValue) !== 1 ? "s" : ""}
          </span>
        </div>
      )
    },
  },
  {
    accessorKey: "affiliateName",
    header: "Assigned To",
    cell: ({ row }) => {
      const { affiliateName, affiliateEmail } = row.original

      if (!affiliateName) {
        return (
          <span className="text-muted-foreground italic text-sm">
            Unassigned
          </span>
        )
      }

      return (
        <div className="flex flex-col">
          <span className="font-medium text-sm">{affiliateName}</span>
          <span className="text-xs text-muted-foreground flex items-center gap-1 truncate max-w-[150px]">
            <Mail className="h-3 w-3 flex-shrink-0" />
            {affiliateEmail}
          </span>
        </div>
      )
    },
  },
  {
    id: "actions",
    cell: ({ row }) => {
      const isAssigned = !!row.original.affiliateName
      const isThisRowLoading = !!(
        isGlobalLoading && selectedId === row.original.id
      )

      return (
        <div className="flex justify-end">
          <Button
            variant={isAssigned ? "secondary" : "primary"}
            size="sm"
            onClick={() => onAssign(row.original)}
            disabled={!!isGlobalLoading && !isThisRowLoading}
            loading={isThisRowLoading}
          >
            {isAssigned ? (
              <>
                <Settings className="h-4 w-4" />
                Edit
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                Assign
              </>
            )}
          </Button>
        </div>
      )
    },
  },
]
