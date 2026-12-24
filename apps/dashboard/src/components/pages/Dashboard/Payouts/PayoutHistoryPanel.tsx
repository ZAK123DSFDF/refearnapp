"use client"

import * as React from "react"
import { useState } from "react"
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  AlertCircle,
  Loader2,
} from "lucide-react"
import { useAppQuery } from "@/hooks/useAppQuery"
import { fetchPayoutHistory } from "@/app/(organization)/organization/[orgId]/dashboard/payout/action"
import { fetchTeamPayoutHistory } from "@/app/(organization)/organization/[orgId]/teams/dashboard/payout/action"

const formatCurrency = (value: number, currency: string = "USD") =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(value)

const formatDate = (value: string | Date) =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value))

interface PayoutHistoryPanelProps {
  orgId: string
  isTeam?: boolean
}

export function PayoutHistoryPanel({
  orgId,
  isTeam = false,
}: PayoutHistoryPanelProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const fetchFn = isTeam ? fetchTeamPayoutHistory : fetchPayoutHistory

  const { data: batches = [], isPending } = useAppQuery(
    ["payout-history", orgId],
    fetchFn,
    [orgId] as const,
    { enabled: Boolean(orgId) }
  )

  if (isPending) {
    return (
      <div className="flex items-center justify-center py-12 text-muted-foreground text-sm gap-2">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading payout history...
      </div>
    )
  }

  if (batches.length === 0) {
    return (
      <div className="rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground">
        No payout history yet. Upload a completed Tremendous or PayPal CSV report
        to record a payout batch here.
      </div>
    )
  }

  const toggleBatch = (batchId: string) =>
    setExpanded((prev) => ({ ...prev, [batchId]: !prev[batchId] }))

  return (
    <div className="space-y-3 pt-2">
      {batches.map((batch, index) => {
        const isOpen = expanded[batch.id] ?? index === 0
        const idColumnLabel =
          batch.provider === "tremendous" ? "Reward / Order ID" : "Transaction ID"

        const batchStatusLabel =
          batch.failedCount > 0
            ? `${batch.failedCount} Failed`
            : batch.paidCount === batch.itemCount && batch.itemCount > 0
              ? "Paid"
              : "Pending"

        const batchStatusClass =
          batch.failedCount > 0
            ? "bg-red-100 text-red-700"
            : batchStatusLabel === "Paid"
              ? "bg-emerald-100 text-emerald-800"
              : "bg-amber-100 text-amber-800"

        return (
          <div
            key={batch.id}
            className="rounded-lg border bg-card overflow-hidden"
          >
            <button
              type="button"
              onClick={() => toggleBatch(batch.id)}
              className="w-full flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted/30 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                {isOpen ? (
                  <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm capitalize">
                      {batch.provider} Payout Batch
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${batchStatusClass}`}
                    >
                      {batchStatusLabel}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {formatDate(batch.createdAt)} · {batch.paidCount} paid
                    {batch.failedCount > 0 ? ` · ${batch.failedCount} failed` : ""}
                    {batch.pendingCount > 0
                      ? ` · ${batch.pendingCount} pending`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="font-semibold text-sm">
                  {formatCurrency(batch.totalAmount, batch.currency)}
                </div>
                <div className="text-xs text-muted-foreground">
                  {batch.itemCount}{" "}
                  {batch.itemCount === 1 ? "payout" : "payouts"}
                </div>
              </div>
            </button>

            {isOpen && (
              <div className="border-t overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted-foreground border-b bg-muted/20">
                    <tr>
                      <th className="px-4 py-2 text-left font-medium">
                        Affiliate
                      </th>
                      <th className="px-4 py-2 text-left font-medium">
                        Ref ID
                      </th>
                      <th className="px-4 py-2 text-left font-medium">
                        {idColumnLabel}
                      </th>
                      <th className="px-4 py-2 text-right font-medium">
                        Amount
                      </th>
                      <th className="px-4 py-2 text-right font-medium">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {batch.records.map((rec) => {
                      const isVerified = rec.verificationStatus === "verified"
                      const isFailed = rec.verificationStatus === "failed"
                      const isPaid = Boolean(rec.paidAt)

                      return (
                        <tr
                          key={rec.id}
                          className="hover:bg-muted/20 transition-colors"
                        >
                          <td className="px-4 py-2.5">
                            <div className="font-medium leading-tight">
                              {rec.affiliateName || rec.affiliateEmail}
                            </div>
                            {rec.affiliateName && (
                              <div className="text-xs text-muted-foreground">
                                {rec.affiliateEmail}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                            {rec.refId ?? "-"}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs">
                            <div>{rec.externalRewardId ?? "-"}</div>
                            {rec.externalOrderId && (
                              <div className="text-[11px] text-muted-foreground">
                                Order: {rec.externalOrderId}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right font-medium whitespace-nowrap">
                            {formatCurrency(rec.amount, rec.currency)}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            {isFailed ? (
                              <span
                                title={rec.failureReason ?? undefined}
                                className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700"
                              >
                                <AlertCircle className="h-3 w-3" />
                                Failed
                                {rec.failureReason
                                  ? ` · ${rec.failureReason}`
                                  : ""}
                              </span>
                            ) : isPaid ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                                <CheckCircle2 className="h-3 w-3" />
                                {isVerified ? "Paid · Verified" : "Paid"}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                                <Clock className="h-3 w-3" />
                                {rec.failureReason || "Pending"}
                              </span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
