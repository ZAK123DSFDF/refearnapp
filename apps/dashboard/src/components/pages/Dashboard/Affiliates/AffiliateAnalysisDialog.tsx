"use client"

import React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { CheckCircle2, XCircle } from "lucide-react"
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog"
import { Alert } from "@/components/arc/alert/alert"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { RiskScoreBadge } from "@/components/ui-custom/RiskScoreBadge"
import { useAppQuery } from "@/hooks/useAppQuery"
import { useAppMutation } from "@/hooks/useAppMutation"
import { api } from "@/lib/apiClient"
import { updateInvoiceStatusAction } from "@/app/(organization)/organization/[orgId]/dashboard/affiliates/action"
import { updateTeamInvoiceStatusAction } from "@/app/(organization)/organization/[orgId]/teams/dashboard/affiliates/action"
import styles from "@/components/ui-custom/ui-chunk1.module.css"

interface AffiliateAnalysisDialogProps {
  orgId: string
  affiliateId: string | null
  isTeam?: boolean
  currency?: string
  onOpenChange: (open: boolean) => void
}

const formatCurrency = (amount: number, currency: string = "USD") =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(amount)

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

const formatDate = (raw: string | Date) => {
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? String(raw) : dateFormatter.format(date)
}

const statusToneMap: Record<
  string,
  "neutral" | "success" | "warning" | "danger" | "info"
> = {
  pending: "warning",
  approved: "success",
  flagged: "danger",
  rejected: "danger",
  paid: "info",
}

const reasonLabelMap: Record<string, string> = {
  self_referral_email: "Email match",
  high_velocity: "High velocity",
  ip_match: "IP match",
}

export function AffiliateAnalysisDialog({
  orgId,
  affiliateId,
  isTeam = false,
  currency = "USD",
  onOpenChange,
}: AffiliateAnalysisDialogProps) {
  const queryClient = useQueryClient()

  const { data, isPending, error } = useAppQuery(
    ["affiliate-analysis", orgId, affiliateId, isTeam],
    (oid, aid) =>
      isTeam
        ? api.organization.teams.dashboard.affiliateAnalysis([oid, aid!])
        : api.organization.dashboard.affiliateAnalysis([oid, aid!]),
    [orgId, affiliateId] as const,
    { enabled: !!affiliateId }
  )

  const updateInvoiceMutation = useAppMutation(
    isTeam ? updateTeamInvoiceStatusAction : updateInvoiceStatusAction,
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) {
          queryClient.invalidateQueries({
            queryKey: ["affiliate-analysis", orgId, affiliateId, isTeam],
          })
          queryClient.invalidateQueries({
            queryKey: [isTeam ? "team-affiliates" : "org-affiliates", orgId],
          })
          queryClient.invalidateQueries({
            queryKey: ["regular-payouts", orgId],
          })
          queryClient.invalidateQueries({
            queryKey: ["unpaid-payouts", orgId],
          })
        }
      },
    }
  )

  return (
    <Dialog open={!!affiliateId} onOpenChange={onOpenChange}>
      <DialogContent
        title="Fraud analysis"
        description="Risk score breakdown across fraud checks and invoice history."
        style={{ width: "min(calc(100% - 32px), 920px)" }}
      >
        {isPending ? (
          <div className={styles.analysisStack} aria-busy="true">
            <Skeleton lines={3} label="Loading affiliate summary" />
            <Skeleton lines={4} label="Loading check breakdown" />
            <Skeleton lines={5} label="Loading invoice history" />
          </div>
        ) : error ? (
          <Alert tone="danger" title="Could not load fraud analysis">
            {String(error)}
          </Alert>
        ) : data ? (
          <div className={styles.analysisStack}>
            <div className={styles.summaryGrid}>
              <div className={styles.summaryBlock}>
                <p className={styles.summaryTitle}>{data.affiliate.name}</p>
                <p className={styles.summaryText}>{data.affiliate.email}</p>
                <p className={styles.summaryText}>
                  PayPal: {data.affiliate.paypalEmail || "Not set"}
                </p>
                <p className={styles.summaryText}>
                  Signup IP: {data.affiliate.signupIp || "Unknown"}
                </p>
              </div>

              <div className={styles.summaryBlock}>
                <p className={styles.summaryLabel}>Overall risk (max)</p>
                <RiskScoreBadge
                  score={data.summary.overallScore}
                  flaggedCount={data.summary.flaggedCount}
                />
                <p className={styles.summaryText}>
                  Average score: {data.summary.avgScore}/100
                </p>
              </div>

              <div className={styles.summaryBlock}>
                <p className={styles.summaryLabel}>Invoice summary</p>
                <p className={styles.summaryText}>
                  Total: {data.summary.totalInvoices}
                </p>
                <p className={styles.summaryText}>
                  Pending: {data.summary.pendingCount} · Held:{" "}
                  {data.summary.heldCount}
                </p>
                <p className={styles.summaryText}>
                  Approved: {data.summary.approvedCount} · Rejected:{" "}
                  {data.summary.rejectedCount}
                </p>
              </div>
            </div>

            <div className={styles.dialogSection}>
              <h4 className={styles.sectionLabel}>Check breakdown</h4>
              <div className={styles.checkGrid}>
                {data.checks.map((check) => (
                  <div key={check.key} className={styles.checkCard}>
                    <div className={styles.checkHead}>
                      <span className={styles.checkTitle}>{check.label}</span>
                      <Badge variant="outline" tone="neutral" size="sm">
                        +{check.weight} pts
                      </Badge>
                    </div>
                    <div className={styles.checkStats}>
                      <span className={styles.checkCount}>
                        {check.triggeredCount}
                      </span>
                      <span className={styles.checkPct}>
                        {check.percentage}% of invoices
                      </span>
                    </div>
                    <div className={styles.progressTrack} aria-hidden="true">
                      <div
                        className={styles.progressFill}
                        style={{ width: `${check.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className={styles.dialogSection}>
              <h4 className={styles.sectionLabel}>
                Invoices ({data.invoices.length})
              </h4>

              {data.invoices.length === 0 ? (
                <Alert tone="info" title="No invoices yet">
                  Invoices appear here once this affiliate generates referred
                  sales.
                </Alert>
              ) : (
                <>
                  <div className={styles.analysisMobileList}>
                    {data.invoices.map((inv) => {
                      const isHeld =
                        !inv.refundedAt &&
                        inv.unpaidAmount > 0 &&
                        inv.holdUntil &&
                        new Date(inv.holdUntil).getTime() > Date.now()
                      const statusLabel =
                        inv.status.charAt(0).toUpperCase() + inv.status.slice(1)

                      return (
                        <div key={inv.id} className={styles.analysisMobileCard}>
                          <div className={styles.checkHead}>
                            <div>
                              <p className={styles.summaryTitle}>
                                {formatCurrency(inv.commission, currency)} ·{" "}
                                {inv.paymentProvider}
                              </p>
                              <p className={styles.summaryText}>
                                {formatDate(inv.createdAt)}
                                {inv.refundedAt ? " · Refunded" : ""}
                              </p>
                            </div>
                            <Badge
                              tone={statusToneMap[inv.status] ?? "neutral"}
                              size="sm"
                            >
                              {statusLabel}
                            </Badge>
                          </div>

                          <RiskScoreBadge
                            score={inv.suspicionScore}
                            showLabel={false}
                          />

                          {inv.suspicionReasons.length > 0 && (
                            <div className={styles.reasonRow}>
                              {inv.suspicionReasons.map((reason) => (
                                <Badge
                                  key={reason}
                                  variant="outline"
                                  tone="neutral"
                                  size="sm"
                                >
                                  {reasonLabelMap[reason] ?? reason}
                                </Badge>
                              ))}
                            </div>
                          )}

                          <p className={styles.summaryText}>
                            Buyer: {inv.buyerEmail || "Not recorded"}
                          </p>
                          <p className={styles.summaryText}>
                            IP: {inv.buyerIp || "Unavailable"}
                          </p>
                          <p className={styles.summaryText}>
                            Hold:{" "}
                            <span
                              className={
                                inv.holdUntil && isHeld
                                  ? styles.toneWarning
                                  : styles.toneSuccess
                              }
                            >
                              {inv.holdUntil ? formatDate(inv.holdUntil) : "Ready"}
                            </span>
                          </p>

                          {inv.status !== "paid" && !inv.refundedAt && (
                            <div className={styles.reviewActions}>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={
                                  updateInvoiceMutation.isPending ||
                                  inv.status === "approved"
                                }
                                onClick={() =>
                                  updateInvoiceMutation.mutate({
                                    orgId,
                                    invoiceId: inv.id,
                                    status: "approved",
                                  })
                                }
                              >
                                <CheckCircle2
                                  size={14}
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                                Approve
                              </Button>
                              <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                disabled={
                                  updateInvoiceMutation.isPending ||
                                  inv.status === "rejected"
                                }
                                onClick={() =>
                                  updateInvoiceMutation.mutate({
                                    orgId,
                                    invoiceId: inv.id,
                                    status: "rejected",
                                  })
                                }
                              >
                                <XCircle
                                  size={14}
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                                Reject
                              </Button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>

                  <div className={styles.analysisTableWrap}>
                    <div className={styles.analysisTableScroll}>
                      <table className={styles.analysisTable}>
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Provider</th>
                            <th>Buyer email and IP</th>
                            <th style={{ textAlign: "right" }}>Commission</th>
                            <th>Hold until</th>
                            <th>Score and signals</th>
                            <th>Status</th>
                            <th style={{ textAlign: "right" }}>Review</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.invoices.map((inv) => {
                            const isHeld =
                              !inv.refundedAt &&
                              inv.unpaidAmount > 0 &&
                              inv.holdUntil &&
                              new Date(inv.holdUntil).getTime() > Date.now()
                            const statusLabel =
                              inv.status.charAt(0).toUpperCase() +
                              inv.status.slice(1)

                            return (
                              <tr key={inv.id}>
                                <td style={{ whiteSpace: "nowrap" }}>
                                  {formatDate(inv.createdAt)}
                                </td>
                                <td style={{ whiteSpace: "nowrap" }}>
                                  {inv.paymentProvider}
                                </td>
                                <td>
                                  <div className={styles.summaryTitle}>
                                    {inv.buyerEmail || "Not recorded"}
                                  </div>
                                  <div className={styles.summaryText}>
                                    {inv.buyerIp || "Unavailable"}
                                  </div>
                                </td>
                                <td className={styles.analysisNum}>
                                  {formatCurrency(inv.commission, currency)}
                                  {inv.refundedAt && (
                                    <div className={styles.toneDanger}>
                                      Refunded
                                    </div>
                                  )}
                                </td>
                                <td style={{ whiteSpace: "nowrap" }}>
                                  <span
                                    className={
                                      inv.holdUntil && isHeld
                                        ? styles.toneWarning
                                        : styles.toneSuccess
                                    }
                                  >
                                    {inv.holdUntil
                                      ? formatDate(inv.holdUntil)
                                      : "Ready"}
                                  </span>
                                </td>
                                <td>
                                  <RiskScoreBadge
                                    score={inv.suspicionScore}
                                    showLabel={false}
                                  />
                                  {inv.suspicionReasons.length > 0 && (
                                    <div className={styles.reasonRow}>
                                      {inv.suspicionReasons.map((reason) => (
                                        <Badge
                                          key={reason}
                                          variant="outline"
                                          tone="neutral"
                                          size="sm"
                                        >
                                          {reasonLabelMap[reason] ?? reason}
                                        </Badge>
                                      ))}
                                    </div>
                                  )}
                                </td>
                                <td>
                                  <Badge
                                    tone={statusToneMap[inv.status] ?? "neutral"}
                                    size="sm"
                                  >
                                    {statusLabel}
                                  </Badge>
                                </td>
                                <td style={{ textAlign: "right" }}>
                                  {inv.status !== "paid" && !inv.refundedAt && (
                                    <div className={styles.reviewActions}>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        iconOnly
                                        aria-label="Approve invoice"
                                        disabled={
                                          updateInvoiceMutation.isPending ||
                                          inv.status === "approved"
                                        }
                                        onClick={() =>
                                          updateInvoiceMutation.mutate({
                                            orgId,
                                            invoiceId: inv.id,
                                            status: "approved",
                                          })
                                        }
                                        className={styles.menuItemSuccess}
                                      >
                                        <CheckCircle2
                                          size={15}
                                          strokeWidth={1.75}
                                          aria-hidden="true"
                                        />
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        iconOnly
                                        aria-label="Reject invoice"
                                        disabled={
                                          updateInvoiceMutation.isPending ||
                                          inv.status === "rejected"
                                        }
                                        onClick={() =>
                                          updateInvoiceMutation.mutate({
                                            orgId,
                                            invoiceId: inv.id,
                                            status: "rejected",
                                          })
                                        }
                                        className={styles.menuItemDanger}
                                      >
                                        <XCircle
                                          size={15}
                                          strokeWidth={1.75}
                                          aria-hidden="true"
                                        />
                                      </Button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
