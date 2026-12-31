"use client"

import React from "react"
import { useQuery } from "@tanstack/react-query"
import { Send, Users } from "lucide-react"
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog"
import { Alert } from "@/components/arc/alert/alert"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { EmptyState } from "@/components/arc/empty-state/empty-state"
import type { PayoutProvider, TremendousFeeMode } from "@/db/schema"
import { previewTremendousPayout } from "@/app/(organization)/organization/[orgId]/dashboard/payout/tremendousActions"
import { previewPaypalPayout } from "@/app/(organization)/organization/[orgId]/dashboard/payout/paypalActions"
import styles from "@/components/ui-custom/ui-chunk2.module.css"

interface PayoutConfirmDialogProps {
  orgId: string
  provider: PayoutProvider | null
  isPaying: boolean
  onConfirm: (provider: PayoutProvider) => void
  onOpenChange: (open: boolean) => void
}

const formatCurrency = (amount: number, currency: string = "USD") =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(amount)

const feeModeLabel: Record<TremendousFeeMode, string> = {
  sender_pays: "Organization pays fees",
  recipient_pays: "Affiliate pays fees",
  split_50_50: "Split 50/50",
}

export function PayoutConfirmDialog({
  orgId,
  provider,
  isPaying,
  onConfirm,
  onOpenChange,
}: PayoutConfirmDialogProps) {
  const isOpen = Boolean(provider)
  const providerLabel = provider === "tremendous" ? "Tremendous" : "PayPal"

  const {
    data: preview,
    isPending,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["payout-preview", orgId, provider],
    enabled: isOpen && Boolean(orgId),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const res =
        provider === "tremendous"
          ? await previewTremendousPayout(orgId)
          : await previewPaypalPayout(orgId)

      if (!res.ok) {
        throw new Error(
          res.toast || res.error || `Failed to load ${providerLabel} preview`
        )
      }
      return res.data
    },
  })

  const showFeeAdjustment =
    preview?.provider === "tremendous" &&
    preview.tremendousFeeMode === "split_50_50" &&
    preview.totalAmount !== preview.totalBaseEligible

  const canConfirm =
    !isPending &&
    !isFetching &&
    !error &&
    Boolean(provider) &&
    (preview?.recipientCount ?? 0) > 0

  const handleOpenChange = (open: boolean) => {
    if (isPaying) return
    onOpenChange(open)
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        title={`Confirm ${providerLabel} payout`}
        description="Review the recipients and exact amounts before sending."
        style={{ width: "min(calc(100% - 32px), 780px)" }}
      >
        {isPending ? (
          <div className={styles.confirmStack} aria-busy="true">
            <Skeleton lines={3} label="Loading payout summary" />
            <Skeleton lines={5} label="Loading recipients" />
          </div>
        ) : error ? (
          <Alert tone="danger" title="Could not load payout preview">
            <div style={{ display: "grid", gap: 12 }}>
              <span>{(error as Error).message}</span>
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => refetch()}
                >
                  Try again
                </Button>
              </div>
            </div>
          </Alert>
        ) : preview ? (
          <div className={styles.confirmStack}>
            <div className={styles.confirmSummary}>
              <div className={styles.confirmStat}>
                <p className={styles.confirmLabel}>Recipients</p>
                <p className={styles.confirmValue}>
                  <Users
                    size={16}
                    strokeWidth={1.75}
                    style={{ color: "var(--text-secondary)" }}
                    aria-hidden="true"
                  />
                  {preview.recipientCount}
                </p>
                {preview.skippedInFlightCount > 0 && (
                  <p className={styles.confirmHint}>
                    {preview.skippedInFlightCount} skipped (in flight)
                  </p>
                )}
              </div>

              <div className={styles.confirmStat}>
                <p className={styles.confirmLabel}>Total to send</p>
                <p
                  className={`${styles.confirmValue} ${styles.confirmValueSuccess}`}
                >
                  {formatCurrency(preview.totalAmount, preview.currency)}
                </p>
                {showFeeAdjustment && (
                  <p className={styles.confirmHint}>
                    Earned:{" "}
                    {formatCurrency(
                      preview.totalBaseEligible,
                      preview.currency
                    )}{" "}
                    (50/50 adjusted)
                  </p>
                )}
              </div>

              <div className={styles.confirmStat}>
                <p className={styles.confirmLabel}>Applied rules</p>
                <p className={styles.confirmHint}>
                  Minimum:{" "}
                  {formatCurrency(
                    preview.minimumPayoutThreshold,
                    preview.currency
                  )}
                </p>
                <p className={styles.confirmHint}>
                  Hold period: {preview.holdPeriodDays}{" "}
                  {preview.holdPeriodDays === 1 ? "day" : "days"}
                </p>
                {preview.provider === "tremendous" && (
                  <p className={styles.confirmHint}>
                    Fees: {feeModeLabel[preview.tremendousFeeMode]}
                  </p>
                )}
                <div style={{ marginTop: 4 }}>
                  <Badge
                    tone={
                      preview.environment === "production"
                        ? "warning"
                        : "success"
                    }
                    size="sm"
                  >
                    {preview.environment === "production"
                      ? "Production"
                      : "Sandbox"}
                  </Badge>
                </div>
              </div>
            </div>

            {preview.recipientCount > 0 &&
              preview.environment === "production" && (
                <Alert tone="warning" title="Live funds">
                  This sends real funds immediately from your connected{" "}
                  {providerLabel} balance.
                </Alert>
              )}

            {preview.skippedInFlightCount > 0 && (
              <Alert tone="info" title="Skipped in-flight payouts">
                {preview.skippedInFlightCount} eligible{" "}
                {preview.skippedInFlightCount === 1 ? "affiliate is" : "affiliates are"}{" "}
                excluded because they already have an unclaimed or in-flight
                payout.
              </Alert>
            )}

            {preview.recipientCount === 0 ? (
              <EmptyState
                title="No affiliates ready for payout"
                description={
                  preview.skippedInFlightCount > 0
                    ? `${preview.skippedInFlightCount} eligible affiliates already have a payout in flight.`
                    : `No affiliates meet the minimum threshold, hold period, and ${providerLabel} email requirements.`
                }
              />
            ) : (
              <>
                <div className={styles.confirmMobileList}>
                  {preview.items.map((item) => (
                    <div
                      key={item.affiliateId}
                      className={styles.confirmMobileCard}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: 8,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div className={styles.batchTitle}>
                            {item.name || item.email}
                          </div>
                          {item.name && (
                            <div className={styles.batchMeta}>{item.email}</div>
                          )}
                        </div>
                        <span className={styles.eligibleAmount}>
                          {formatCurrency(item.amount, item.currency)}
                        </span>
                      </div>
                      <p className={styles.confirmHint}>
                        {providerLabel}: {item.recipientEmail}
                      </p>
                    </div>
                  ))}
                </div>

                <div className={styles.confirmTableWrap}>
                  <table className={styles.batchTable}>
                    <thead>
                      <tr>
                        <th>Affiliate</th>
                        <th>{providerLabel} email</th>
                        {showFeeAdjustment && (
                          <th style={{ textAlign: "right" }}>Earned</th>
                        )}
                        <th style={{ textAlign: "right" }}>Payout amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.items.map((item) => (
                        <tr key={item.affiliateId}>
                          <td>
                            <div className={styles.batchTitle}>
                              {item.name || item.email}
                            </div>
                            {item.name && (
                              <div className={styles.batchMeta}>
                                {item.email}
                              </div>
                            )}
                          </td>
                          <td className={styles.confirmHint}>
                            {item.recipientEmail}
                          </td>
                          {showFeeAdjustment && (
                            <td
                              style={{
                                textAlign: "right",
                                fontVariantNumeric: "tabular-nums",
                                color: "var(--text-secondary)",
                              }}
                            >
                              {formatCurrency(item.baseEligible, item.currency)}
                            </td>
                          )}
                          <td
                            style={{ textAlign: "right" }}
                            className={styles.eligibleAmount}
                          >
                            {formatCurrency(item.amount, item.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div className={styles.confirmFooter}>
              <p className={styles.confirmHint}>
                {preview.recipientCount > 0
                  ? `Total: ${formatCurrency(preview.totalAmount, preview.currency)} to ${preview.recipientCount} ${preview.recipientCount === 1 ? "affiliate" : "affiliates"}`
                  : ""}
              </p>
              <div className={styles.actionGroup}>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isPaying}
                  onClick={() => handleOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  loading={isPaying}
                  disabled={!canConfirm}
                  onClick={() => provider && onConfirm(provider)}
                >
                  <Send size={14} strokeWidth={1.75} aria-hidden="true" />
                  {preview.recipientCount > 0
                    ? `Pay ${formatCurrency(preview.totalAmount, preview.currency)}`
                    : "Pay now"}
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
