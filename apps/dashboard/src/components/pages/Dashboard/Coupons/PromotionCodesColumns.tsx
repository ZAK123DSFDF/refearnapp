"use client"

import { ColumnDef } from "@tanstack/react-table"
import { Clock, Mail, Settings, UserPlus } from "lucide-react"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { PromotionCodeType } from "@/lib/types/organization/promotion"
import { formatCurrency } from "@/util/Formatter"

type PromotionCodeWithCurrency = PromotionCodeType & { currency?: string }

export const PromotionCodesColumns = (
  onAssign: (code: PromotionCodeWithCurrency) => void,
  isGlobalLoading?: boolean,
  selectedId?: string | null
): ColumnDef<PromotionCodeWithCurrency>[] => [
  {
    accessorKey: "code",
    header: "Coupon code",
    cell: ({ row }) => (
      <Badge tone="info" size="md">
        {row.original.code}
      </Badge>
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const label =
        row.original.status.charAt(0).toUpperCase() +
        row.original.status.slice(1)
      return (
        <Badge
          tone={row.original.status === "active" ? "success" : "neutral"}
          size="sm"
        >
          {label}
        </Badge>
      )
    },
  },
  {
    accessorKey: "discountValue",
    header: "Discount",
    cell: ({ row }) => {
      const { discountValue, discountType, currency } = row.original
      const isFlat = discountType === "FLAT_FEE"
      return (
        <span style={{ fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>
          {isFlat
            ? formatCurrency(Number(discountValue), currency)
            : `${discountValue}%`}
        </span>
      )
    },
  },
  {
    accessorKey: "commissionValue",
    header: "Affiliate commission",
    cell: ({ row }) => {
      const { affiliateName, commissionValue, commissionType, currency } =
        row.original
      if (!affiliateName || !commissionValue) {
        return <span style={{ color: "var(--text-muted)" }}>-</span>
      }
      return (
        <Badge tone="success" size="sm">
          {commissionType === "FLAT_FEE"
            ? formatCurrency(Number(commissionValue), currency)
            : `${commissionValue}%`}
        </Badge>
      )
    },
  },
  {
    accessorKey: "commissionDurationValue",
    header: "Duration",
    cell: ({ row }) => {
      const { affiliateName, commissionDurationValue, commissionDurationUnit } =
        row.original
      if (!affiliateName || commissionDurationValue === null) {
        return <span style={{ color: "var(--text-muted)" }}>-</span>
      }
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: "var(--text-sm)",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <Clock
            size={14}
            strokeWidth={1.75}
            style={{ color: "var(--text-muted)" }}
            aria-hidden="true"
          />
          {commissionDurationValue} {commissionDurationUnit}
          {Number(commissionDurationValue) !== 1 ? "s" : ""}
        </span>
      )
    },
  },
  {
    accessorKey: "affiliateName",
    header: "Assigned to",
    cell: ({ row }) => {
      const { affiliateName, affiliateEmail } = row.original
      if (!affiliateName) {
        return (
          <span style={{ color: "var(--text-muted)", fontSize: "var(--text-sm)" }}>
            Unassigned
          </span>
        )
      }
      return (
        <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
          <span style={{ fontSize: "var(--text-sm)", fontWeight: 500 }}>
            {affiliateName}
          </span>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: "var(--text-xs)",
              color: "var(--text-muted)",
              maxWidth: 180,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            <Mail size={12} strokeWidth={1.75} aria-hidden="true" />
            {affiliateEmail}
          </span>
        </div>
      )
    },
  },
  {
    id: "actions",
    header: () => <div style={{ textAlign: "right" }}>Actions</div>,
    cell: ({ row }) => {
      const isAssigned = !!row.original.affiliateName
      const isThisRowLoading = !!(
        isGlobalLoading && selectedId === row.original.id
      )

      return (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onAssign(row.original)}
            disabled={!!isGlobalLoading && !isThisRowLoading}
            loading={isThisRowLoading}
          >
            {isAssigned ? (
              <>
                <Settings size={14} strokeWidth={1.75} aria-hidden="true" />
                Edit
              </>
            ) : (
              <>
                <UserPlus size={14} strokeWidth={1.75} aria-hidden="true" />
                Assign
              </>
            )}
          </Button>
        </div>
      )
    },
  },
]
