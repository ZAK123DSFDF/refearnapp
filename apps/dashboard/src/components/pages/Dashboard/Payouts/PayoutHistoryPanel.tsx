"use client"

import * as React from "react"
import { useState } from "react"
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
} from "lucide-react"
import { Badge } from "@/components/arc/badge/badge"
import { EmptyState } from "@/components/arc/empty-state/empty-state"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { useAppQuery } from "@/hooks/useAppQuery"
import { fetchPayoutHistory } from "@/app/(organization)/organization/[orgId]/dashboard/payout/action"
import { fetchTeamPayoutHistory } from "@/app/(organization)/organization/[orgId]/teams/dashboard/payout/action"
import styles from "@/components/ui-custom/ui-chunk2.module.css"

const formatCurrency = (value: number, currency: string = "USD") =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(value)

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
})

const formatDate = (value: string | Date) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : `${dateFormatter.format(date)} UTC`
}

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
      <div className={styles.historyStack} aria-busy="true">
        <Skeleton lines={3} label="Loading payout history" />
        <Skeleton lines={3} label="Loading payout batches" />
      </div>
    )
  }

  if (batches.length === 0) {
    return (
      <EmptyState
        title="No payout history yet"
        description="Run a payout or upload a completed Tremendous or PayPal CSV report to record a batch here."
      />
    )
  }

  const toggleBatch = (batchId: string) =>
    setExpanded((prev) => ({ ...prev, [batchId]: !prev[batchId] }))

  return (
    <div className={styles.historyStack}>
      {batches.map((batch, index) => {
        const isOpen = expanded[batch.id] ?? index === 0
        const providerLabel =
          batch.provider === "tremendous" ? "Tremendous" : "PayPal"
        const idColumnLabel =
          batch.provider === "tremendous" ? "Reward or order ID" : "Transaction ID"

        const batchStatusLabel =
          batch.failedCount > 0
            ? `${batch.failedCount} failed`
            : batch.paidCount === batch.itemCount && batch.itemCount > 0
              ? "Paid"
              : "Pending"

        const batchTone: "danger" | "success" | "warning" =
          batch.failedCount > 0
            ? "danger"
            : batchStatusLabel === "Paid"
              ? "success"
              : "warning"

        return (
          <div key={batch.id} className={styles.batchCard}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => toggleBatch(batch.id)}
              className={styles.batchTrigger}
            >
              <div className={styles.batchHeadLeft}>
                {isOpen ? (
                  <ChevronDown
                    size={16}
                    strokeWidth={1.75}
                    style={{ color: "var(--text-muted)", flex: "none" }}
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronRight
                    size={16}
                    strokeWidth={1.75}
                    style={{ color: "var(--text-muted)", flex: "none" }}
                    aria-hidden="true"
                  />
                )}
                <div style={{ minWidth: 0 }}>
                  <div className={styles.batchTitleRow}>
                    <span className={styles.batchTitle}>
                      {providerLabel} payout batch
                    </span>
                    <Badge tone={batchTone} size="sm">
                      {batchStatusLabel}
                    </Badge>
                  </div>
                  <p className={styles.batchMeta}>
                    {formatDate(batch.createdAt)} · {batch.paidCount} paid
                    {batch.failedCount > 0
                      ? ` · ${batch.failedCount} failed`
                      : ""}
                    {batch.pendingCount > 0
                      ? ` · ${batch.pendingCount} pending`
                      : ""}
                  </p>
                </div>
              </div>

              <div className={styles.batchAmountCol}>
                <div className={styles.batchAmount}>
                  {formatCurrency(batch.totalAmount, batch.currency)}
                </div>
                <div className={styles.batchMeta}>
                  {batch.itemCount}{" "}
                  {batch.itemCount === 1 ? "payout" : "payouts"}
                </div>
              </div>
            </button>

            {isOpen && (
              <div className={styles.batchTableWrap}>
                <table className={styles.batchTable}>
                  <thead>
                    <tr>
                      <th>Affiliate</th>
                      <th>Ref ID</th>
                      <th>{idColumnLabel}</th>
                      <th style={{ textAlign: "right" }}>Amount</th>
                      <th style={{ textAlign: "right" }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batch.records.map((rec) => {
                      const isVerified = rec.verificationStatus === "verified"
                      const isFailed = rec.verificationStatus === "failed"
                      const isPaid = Boolean(rec.paidAt)

                      return (
                        <tr key={rec.id}>
                          <td>
                            <div className={styles.batchTitle}>
                              {rec.affiliateName || rec.affiliateEmail}
                            </div>
                            {rec.affiliateName && (
                              <div className={styles.batchMeta}>
                                {rec.affiliateEmail}
                              </div>
                            )}
                          </td>
                          <td className={styles.monoText}>
                            {rec.refId ?? "-"}
                          </td>
                          <td className={styles.monoText}>
                            <div>{rec.externalRewardId ?? "-"}</div>
                            {rec.externalOrderId && (
                              <div>Order: {rec.externalOrderId}</div>
                            )}
                          </td>
                          <td
                            style={{
                              textAlign: "right",
                              fontWeight: 500,
                              fontVariantNumeric: "tabular-nums",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {formatCurrency(rec.amount, rec.currency)}
                          </td>
                          <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                            {isFailed ? (
                              <Badge
                                tone="danger"
                                size="sm"
                                icon={
                                  <AlertCircle
                                    size={12}
                                    strokeWidth={1.75}
                                    aria-hidden="true"
                                  />
                                }
                              >
                                {rec.failureReason
                                  ? `Failed: ${rec.failureReason}`
                                  : "Failed"}
                              </Badge>
                            ) : isPaid ? (
                              <Badge
                                tone="success"
                                size="sm"
                                icon={
                                  <CheckCircle2
                                    size={12}
                                    strokeWidth={1.75}
                                    aria-hidden="true"
                                  />
                                }
                              >
                                {isVerified ? "Paid, verified" : "Paid"}
                              </Badge>
                            ) : (
                              <Badge
                                tone="warning"
                                size="sm"
                                icon={
                                  <Clock
                                    size={12}
                                    strokeWidth={1.75}
                                    aria-hidden="true"
                                  />
                                }
                              >
                                {rec.failureReason || "Pending"}
                              </Badge>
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
