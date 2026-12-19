"use client"

import { Button } from "@/components/ui/button"
import { LinksDialog } from "@/components/ui-custom/LinksDialog"
import {
  RiskScoreBadge,
  RiskStatusDot,
} from "@/components/ui-custom/RiskScoreBadge"
import { ShieldAlert } from "lucide-react"

const formatCurrency = (value: any, currency: string = "USD") => {
  const amount = parseFloat(value)
  if (isNaN(amount)) return "-"
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(amount)
}

const INTERACTIVE_CLASS =
  "p-0 h-auto font-medium text-slate-900 underline decoration-dashed decoration-slate-300 underline-offset-4 cursor-help hover:text-slate-600 transition-colors text-left"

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
          <div className="flex items-center gap-2 min-w-0">
            {dot}
            <button
              onClick={() => onEmailClick(row.original.id)}
              className={`${INTERACTIVE_CLASS} truncate`}
            >
              {email}
            </button>
          </div>
        )
      }
      return (
        <div className="flex items-center gap-2 min-w-0">
          {dot}
          <span className="lowercase text-sm truncate">{email}</span>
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
        title="Affiliate Links"
        description="All links created by this affiliate."
        triggerClassName={INTERACTIVE_CLASS}
      />
    ),
  } as any,
  visitors: {
    accessorKey: "visitors",
    header: "Visitors",
    cell: ({ row }: any) => <div>{row.getValue("visitors")}</div>,
  },
  sales: {
    accessorKey: "sales",
    header: "Sales",
    cell: ({ row }: any) => <div>{row.getValue("sales")}</div>,
  },
  commission: {
    accessorKey: "commission",
    header: () => <div className="text-right">Commission</div>,
    cell: ({ row }: any) => {
      const currency = row.original.currency || "USD"
      return (
        <div className="text-right font-medium whitespace-nowrap">
          {formatCurrency(row.getValue("commission"), currency)}
        </div>
      )
    },
  },
  paid: {
    accessorKey: "paid",
    header: () => <div className="text-right">Paid</div>,
    cell: ({ row }: any) => {
      const currency = row.original.currency || "USD"
      return (
        <div className="text-right font-medium whitespace-nowrap">
          {formatCurrency(row.getValue("paid"), currency)}
        </div>
      )
    },
  },
  unpaid: {
    accessorKey: "unpaid",
    header: () => <div className="text-right">Unpaid</div>,
    cell: ({ row }: any) => {
      const currency = row.original.currency || "USD"
      return (
        <div className="text-right font-medium whitespace-nowrap">
          {formatCurrency(row.getValue("unpaid"), currency)}
        </div>
      )
    },
  },
  riskScore: {
    id: "riskScore",
    header: "Risk Score",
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
        variant="outline"
        size="sm"
        className="h-7 text-xs gap-1.5 whitespace-nowrap shrink-0"
        onClick={() => onAnalyzeClick?.(row.original.id)}
      >
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
        Show Analysis
      </Button>
    ),
  },
})

export const commonAffiliateColumns = getCommonAffiliateColumns()
