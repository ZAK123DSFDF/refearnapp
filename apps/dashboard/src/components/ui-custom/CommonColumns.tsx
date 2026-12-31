"use client"

import { ShieldAlert } from "lucide-react"
import { Button } from "@/components/arc/button/button"
import { LinksDialog } from "@/components/ui-custom/LinksDialog"
import {
  RiskScoreBadge,
  RiskStatusDot,
} from "@/components/ui-custom/RiskScoreBadge"
import styles from "./ui-chunk1.module.css"

const formatCurrency = (value: any, currency: string = "USD") => {
  const amount = parseFloat(value)
  if (isNaN(amount)) return "-"
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(amount)
}

export const getCommonAffiliateColumns = (
  onEmailClick?: (id: string) => void,
  onAnalyzeClick?: (id: string) => void
) => ({
  email: {
    accessorKey: "email",
    header: "Email",
    cell: ({ row }: any) => {
      const email = row.getValue("email")
      const dot = (
        <RiskStatusDot
          score={row.original.maxSuspicionScore ?? 0}
          flaggedCount={row.original.flaggedCount ?? 0}
          heldUnpaid={row.original.heldUnpaid ?? 0}
        />
      )

      if (onEmailClick) {
        return (
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            {dot}
            <button
              type="button"
              onClick={() => onEmailClick(row.original.id)}
              className={styles.cellLink}
            >
              {email}
            </button>
          </div>
        )
      }
      return (
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          {dot}
          <span
            style={{
              fontSize: "var(--text-sm)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {email}
          </span>
        </div>
      )
    },
  } as any,
  links: {
    id: "links",
    header: "Links",
    cell: ({ row }: any) => (
      <LinksDialog
        links={row.original.links}
        title="Affiliate links"
        description="All links created by this affiliate."
        triggerClassName={styles.cellLink}
      />
    ),
  } as any,
  visitors: {
    accessorKey: "visitors",
    header: "Visitors",
    cell: ({ row }: any) => (
      <span style={{ fontVariantNumeric: "tabular-nums" }}>
        {row.getValue("visitors")}
      </span>
    ),
  },
  sales: {
    accessorKey: "sales",
    header: "Sales",
    cell: ({ row }: any) => (
      <span style={{ fontVariantNumeric: "tabular-nums" }}>
        {row.getValue("sales")}
      </span>
    ),
  },
  commission: {
    accessorKey: "commission",
    header: () => <div style={{ textAlign: "right" }}>Commission</div>,
    cell: ({ row }: any) => {
      const currency = row.original.currency || "USD"
      return (
        <div
          style={{
            textAlign: "right",
            fontWeight: 500,
            fontVariantNumeric: "tabular-nums",
            whiteSpace: "nowrap",
          }}
        >
          {formatCurrency(row.getValue("commission"), currency)}
        </div>
      )
    },
  },
  paid: {
    accessorKey: "paid",
    header: () => <div style={{ textAlign: "right" }}>Paid</div>,
    cell: ({ row }: any) => {
      const currency = row.original.currency || "USD"
      return (
        <div
          style={{
            textAlign: "right",
            fontWeight: 500,
            fontVariantNumeric: "tabular-nums",
            whiteSpace: "nowrap",
          }}
        >
          {formatCurrency(row.getValue("paid"), currency)}
        </div>
      )
    },
  },
  unpaid: {
    accessorKey: "unpaid",
    header: () => <div style={{ textAlign: "right" }}>Unpaid</div>,
    cell: ({ row }: any) => {
      const currency = row.original.currency || "USD"
      return (
        <div
          style={{
            textAlign: "right",
            fontWeight: 500,
            fontVariantNumeric: "tabular-nums",
            whiteSpace: "nowrap",
          }}
        >
          {formatCurrency(row.getValue("unpaid"), currency)}
        </div>
      )
    },
  },
  riskScore: {
    id: "riskScore",
    header: "Risk score",
    cell: ({ row }: any) => (
      <RiskScoreBadge
        score={row.original.maxSuspicionScore ?? 0}
        flaggedCount={row.original.flaggedCount ?? 0}
      />
    ),
  },
  analysis: {
    id: "analysis",
    header: "Analysis",
    cell: ({ row }: any) => (
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => onAnalyzeClick?.(row.original.id)}
      >
        <ShieldAlert size={14} strokeWidth={1.75} aria-hidden="true" />
        Show analysis
      </Button>
    ),
  },
})

export const commonAffiliateColumns = getCommonAffiliateColumns()
