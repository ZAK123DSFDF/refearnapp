"use client"

import React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { CheckCircle2, ShieldAlert, X, XCircle } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { RiskScoreBadge } from "@/components/ui-custom/RiskScoreBadge"
import { useAppQuery } from "@/hooks/useAppQuery"
import { useAppMutation } from "@/hooks/useAppMutation"
import { api } from "@/lib/apiClient"
import { updateInvoiceStatusAction } from "@/app/(organization)/organization/[orgId]/dashboard/affiliates/action"
import { updateTeamInvoiceStatusAction } from "@/app/(organization)/organization/[orgId]/teams/dashboard/affiliates/action"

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

const statusBadgeStyle: Record<string, string> = {
  pending: "bg-slate-100 text-slate-700",
  approved: "bg-emerald-100 text-emerald-700",
  flagged: "bg-red-100 text-red-700",
  rejected: "bg-rose-100 text-rose-800",
  paid: "bg-blue-100 text-blue-700",
}

const reasonLabelMap: Record<string, string> = {
  self_referral_email: "Email Match",
  high_velocity: "High Velocity",
  ip_match: "IP Match",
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
        affiliate={false}
        hideCloseIcon={true}
        className="flex flex-col gap-0 p-0 w-[calc(100vw-1rem)] sm:w-[calc(100vw-2rem)] max-w-5xl max-h-[90dvh] rounded-xl overflow-hidden"
      >
        {/* Fixed Header — X button always stays pinned top-right */}
        <div className="shrink-0 flex items-start justify-between gap-3 border-b px-4 py-4 sm:px-6 bg-background">
          <DialogHeader className="text-left space-y-1 min-w-0">
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
              <ShieldAlert className="w-5 h-5 text-slate-700 shrink-0" />
              <span className="truncate">Fraud Analysis</span>
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              Risk score breakdown across all fraud checks and invoice history.
            </DialogDescription>
          </DialogHeader>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close analysis dialog"
            className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-6">
          {isPending ? (
            <div className="space-y-4">
              <Skeleton className="h-24 w-full rounded-lg" />
              <Skeleton className="h-28 w-full rounded-lg" />
              <Skeleton className="h-48 w-full rounded-lg" />
            </div>
          ) : error ? (
            <div className="py-10 text-center text-sm text-red-600">
              {error}
            </div>
          ) : data ? (
            <div className="space-y-6 pb-2">
              {/* Summary Header */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 rounded-xl border bg-slate-50/70 p-4">
                <div className="sm:col-span-2 space-y-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {data.affiliate.name}
                  </p>
                  <p className="text-xs text-slate-600 break-all">
                    {data.affiliate.email}
                  </p>
                  <div className="flex flex-col sm:flex-row sm:flex-wrap gap-1 sm:gap-x-4 pt-1 text-xs text-slate-500">
                    <span className="break-all">
                      PayPal:{" "}
                      <strong className="text-slate-700">
                        {data.affiliate.paypalEmail || "Not set"}
                      </strong>
                    </span>
                    <span className="break-all">
                      Signup IP:{" "}
                      <strong className="text-slate-700">
                        {data.affiliate.signupIp || "Unknown"}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Overall Risk (Max)
                  </p>
                  <RiskScoreBadge
                    score={data.summary.overallScore}
                    flaggedCount={data.summary.flaggedCount}
                  />
                  <p className="text-xs text-slate-500">
                    Avg score: {data.summary.avgScore}/100
                  </p>
                </div>

                <div className="space-y-1 text-xs text-slate-600">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Invoice Summary
                  </p>
                  <p>Total: {data.summary.totalInvoices}</p>
                  <p>
                    Pending: {data.summary.pendingCount} · Held:{" "}
                    {data.summary.heldCount}
                  </p>
                  <p>
                    Approved: {data.summary.approvedCount} · Rejected:{" "}
                    {data.summary.rejectedCount}
                  </p>
                </div>
              </div>

              {/* Check Breakdown */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Check Breakdown
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {data.checks.map((check) => (
                    <div
                      key={check.key}
                      className="rounded-lg border p-3 bg-white space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">
                          {check.label}
                        </span>
                        <Badge
                          variant="outline"
                          className="text-[10px] whitespace-nowrap shrink-0"
                        >
                          +{check.weight} pts
                        </Badge>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-lg font-bold text-slate-900">
                          {check.triggeredCount}
                        </span>
                        <span className="text-xs text-slate-500 whitespace-nowrap">
                          {check.percentage}% of invoices
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-indigo-500"
                          style={{ width: `${check.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Invoice History */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Invoices ({data.invoices.length})
                </h4>

                {data.invoices.length === 0 ? (
                  <div className="rounded-lg border py-8 text-center text-sm text-muted-foreground">
                    No invoices recorded for this affiliate yet.
                  </div>
                ) : (
                  <>
                    {/* Mobile Stacked Cards (< md) */}
                    <div className="space-y-3 md:hidden">
                      {data.invoices.map((inv) => {
                        const isHeld =
                          !inv.refundedAt &&
                          inv.unpaidAmount > 0 &&
                          inv.holdUntil &&
                          new Date(inv.holdUntil) > new Date()

                        return (
                          <div
                            key={inv.id}
                            className="rounded-lg border bg-white p-3 space-y-2.5 text-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900">
                                  {formatCurrency(inv.commission, currency)}{" "}
                                  <span className="font-normal text-slate-500 capitalize">
                                    · {inv.paymentProvider}
                                  </span>
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {new Date(inv.createdAt).toLocaleDateString()}
                                  {inv.refundedAt ? " · Refunded" : ""}
                                </p>
                              </div>
                              <span
                                className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium capitalize shrink-0 ${statusBadgeStyle[inv.status] ?? "bg-slate-100 text-slate-700"}`}
                              >
                                {inv.status}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <RiskScoreBadge
                                score={inv.suspicionScore}
                                showLabel={false}
                              />
                              {inv.suspicionReasons.map((reason) => (
                                <Badge
                                  key={reason}
                                  variant="outline"
                                  className="text-[10px] px-1.5 py-0.5"
                                >
                                  {reasonLabelMap[reason] ?? reason}
                                </Badge>
                              ))}
                            </div>

                            <div className="grid grid-cols-1 gap-1 text-[11px] text-slate-600 border-t pt-2">
                              <p className="break-all">
                                Buyer: {inv.buyerEmail || "—"}
                              </p>
                              <p>IP: {inv.buyerIp || "IP unavailable"}</p>
                              <p>
                                Hold:{" "}
                                {inv.holdUntil ? (
                                  <span
                                    className={
                                      isHeld
                                        ? "text-amber-700 font-medium"
                                        : "text-emerald-700"
                                    }
                                  >
                                    {new Date(
                                      inv.holdUntil
                                    ).toLocaleDateString()}
                                  </span>
                                ) : (
                                  <span className="text-emerald-700">
                                    Ready
                                  </span>
                                )}
                              </p>
                            </div>

                            {inv.status !== "paid" && !inv.refundedAt && (
                              <div className="flex items-center gap-2 border-t pt-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="flex-1 h-8 text-xs text-emerald-700 border-emerald-200 hover:bg-emerald-50"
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
                                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="flex-1 h-8 text-xs text-red-700 border-red-200 hover:bg-red-50"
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
                                  <XCircle className="w-3.5 h-3.5 mr-1" />
                                  Reject
                                </Button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>

                    {/* Desktop Table (md+) */}
                    <div className="hidden md:block overflow-x-auto rounded-lg border">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 text-slate-500 border-b">
                          <tr>
                            <th className="px-3 py-2 text-left font-semibold whitespace-nowrap">
                              Date
                            </th>
                            <th className="px-3 py-2 text-left font-semibold whitespace-nowrap">
                              Provider
                            </th>
                            <th className="px-3 py-2 text-left font-semibold whitespace-nowrap">
                              Buyer Email / IP
                            </th>
                            <th className="px-3 py-2 text-right font-semibold whitespace-nowrap">
                              Commission
                            </th>
                            <th className="px-3 py-2 text-left font-semibold whitespace-nowrap">
                              Hold Until
                            </th>
                            <th className="px-3 py-2 text-left font-semibold whitespace-nowrap">
                              Score & Signals
                            </th>
                            <th className="px-3 py-2 text-left font-semibold whitespace-nowrap">
                              Status
                            </th>
                            <th className="px-3 py-2 text-right font-semibold whitespace-nowrap">
                              Review
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {data.invoices.map((inv) => {
                            const isHeld =
                              !inv.refundedAt &&
                              inv.unpaidAmount > 0 &&
                              inv.holdUntil &&
                              new Date(inv.holdUntil) > new Date()

                            return (
                              <tr key={inv.id} className="hover:bg-slate-50/60">
                                <td className="px-3 py-2.5 whitespace-nowrap">
                                  {new Date(inv.createdAt).toLocaleDateString()}
                                </td>
                                <td className="px-3 py-2.5 capitalize whitespace-nowrap">
                                  {inv.paymentProvider}
                                </td>
                                <td className="px-3 py-2.5">
                                  <div className="truncate max-w-[180px]">
                                    {inv.buyerEmail || "—"}
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    {inv.buyerIp || "IP unavailable"}
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                                  {formatCurrency(inv.commission, currency)}
                                  {inv.refundedAt && (
                                    <div className="text-[10px] text-red-500">
                                      Refunded
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-2.5 whitespace-nowrap">
                                  {inv.holdUntil ? (
                                    <span
                                      className={
                                        isHeld
                                          ? "text-amber-700 font-medium"
                                          : "text-emerald-700"
                                      }
                                    >
                                      {new Date(
                                        inv.holdUntil
                                      ).toLocaleDateString()}
                                    </span>
                                  ) : (
                                    <span className="text-emerald-700">
                                      Ready
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2.5">
                                  <RiskScoreBadge
                                    score={inv.suspicionScore}
                                    showLabel={false}
                                  />
                                  {inv.suspicionReasons.length > 0 && (
                                    <div className="flex flex-wrap gap-1 mt-1">
                                      {inv.suspicionReasons.map((reason) => (
                                        <Badge
                                          key={reason}
                                          variant="outline"
                                          className="text-[10px] px-1.5 py-0 whitespace-nowrap"
                                        >
                                          {reasonLabelMap[reason] ?? reason}
                                        </Badge>
                                      ))}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-2.5 whitespace-nowrap">
                                  <span
                                    className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${statusBadgeStyle[inv.status] ?? "bg-slate-100 text-slate-700"}`}
                                  >
                                    {inv.status}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                  {inv.status !== "paid" && !inv.refundedAt && (
                                    <div className="inline-flex items-center gap-1">
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-7 px-2 text-emerald-700 hover:bg-emerald-50"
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
                                        title="Approve invoice"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-7 px-2 text-red-700 hover:bg-red-50"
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
                                        title="Reject invoice"
                                      >
                                        <XCircle className="w-3.5 h-3.5" />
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
                  </>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
