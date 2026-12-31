"use client"

import React, { useEffect, useRef, useState } from "react"
import { ColumnDef } from "@tanstack/react-table"
import { useAtomValue } from "jotai"
import { Check, Copy, Info } from "lucide-react"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { formatCurrency } from "@/util/Formatter"
import { AffiliateCouponData } from "@/lib/types/affiliate/affiliateCouponData"
import { tableCustomizationAtom } from "@/store/DashboardCustomizationAtom"

function CouponCodeCell({
  code,
  showCustomToast,
}: {
  code: string
  showCustomToast: any
}) {
  const dashboardTable = useAtomValue(tableCustomizationAtom)
  const [isHovered, setIsHovered] = useState(false)
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      showCustomToast?.({
        type: "success",
        title: "Copied",
        description: `Code ${code} copied to clipboard.`,
        affiliate: true,
      })
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => setCopied(false), 1400)
    } catch {
      setCopied(false)
      showCustomToast?.({
        type: "error",
        title: "Copy failed",
        description: "Select the code and copy it manually.",
        affiliate: true,
      })
    }
  }

  const iconColor =
    copied || isHovered
      ? dashboardTable.tableIconHoverColor || undefined
      : dashboardTable.tableIconColor || undefined
  const iconBg =
    !copied && isHovered
      ? dashboardTable.tableIconHoverBackgroundColor || undefined
      : undefined

  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <Badge tone="info" size="md">
        {code}
      </Badge>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        iconOnly
        aria-label={copied ? `Copied ${code}` : `Copy code ${code}`}
        onClick={handleCopy}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        style={
          iconColor || iconBg
            ? { color: iconColor, backgroundColor: iconBg }
            : undefined
        }
      >
        {copied ? (
          <Check size={14} strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
        )}
      </Button>
    </div>
  )
}

export const affiliateCouponColumns = (
  onDetails: (coupon: AffiliateCouponData) => void,
  showCustomToast: any,
  showNotification: boolean = true
): ColumnDef<AffiliateCouponData>[] => [
  {
    accessorKey: "code",
    header: "Coupon code",
    cell: ({ row }) => (
      <CouponCodeCell
        code={row.original.code}
        showCustomToast={showCustomToast}
      />
    ),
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
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onDetails(row.original)}
          >
            <Info size={14} strokeWidth={1.75} aria-hidden="true" />
            Details
          </Button>
          {isNew && (
            <Badge tone="info" size="sm">
              New
            </Badge>
          )}
        </div>
      )
    },
  },
]
