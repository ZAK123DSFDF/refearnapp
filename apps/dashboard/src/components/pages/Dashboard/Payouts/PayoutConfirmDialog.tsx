"use client"

import React from "react"
import { useQuery } from "@tanstack/react-query"
import { AlertTriangle, Info, Loader2, Send, Users, X } from "lucide-react"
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
import type { PayoutProvider, TremendousFeeMode } from "@/db/schema"
import { previewTremendousPayout } from "@/app/(organization)/organization/[orgId]/dashboard/payout/tremendousActions"
import { previewPaypalPayout } from "@/app/(organization)/organization/[orgId]/dashboard/payout/paypalActions"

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
  sender_pays: "Org pays fees",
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
        affiliate={false}
        hideCloseIcon={true}
        className="flex flex-col gap-0 p-0 w-[calc(100vw-1rem)] sm:w-[calc(100vw-2rem)] max-w-4xl max-h-[90dvh] rounded-xl overflow-hidden"
      >
        {/* Pinned Header */}
        <div className="shrink-0 flex items-start justify-between gap-3 border-b px-4 py-4 sm:px-6 bg-background">
          <DialogHeader className="text-left space-y-1 min-w-0">
            <DialogTitle className="flex flex-wrap items-center gap-2 text-base sm:text-lg">
              <Send className="w-5 h-5 text-primary shrink-0" />
              <span>Confirm {providerLabel} Payout</span>
              {preview && (
                <Badge
                  variant="outline"
                  className={
                    preview.environment === "production"
                      ? "text-[10px] uppercase border-amber-300 bg-amber-50 text-amber-800"
                      : "text-[10px] uppercase border-emerald-300 bg-emerald-50 text-emerald-800"
                  }
                >
                  {preview.environment}
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              Review the exact recipients and amounts before sending this
              payout.
            </DialogDescription>
          </DialogHeader>
          <button
            type="button"
            onClick={() => handleOpenChange(false)}
            disabled={isPaying}
            aria-label="Close payout confirmation dialog"
            className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-6">
          {isPending ? (
            <div className="space-y-4">
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-48 w-full rounded-lg" />
            </div>
          ) : error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 space-y-3">
              <p>{(error as Error).message}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => refetch()}
              >
                Try Again
              </Button>
            </div>
          ) : preview ? (
            <div className="space-y-4 pb-2">
              {/* Summary Card */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border bg-slate-50/70 p-4">
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Recipients
                  </p>
                  <p className="text-xl font-bold text-slate-900 flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-slate-500" />
                    {preview.recipientCount}
                  </p>
                  {preview.skippedInFlightCount > 0 && (
                    <p className="text-xs text-slate-500">
                      {preview.skippedInFlightCount} skipped (payout in flight)
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Total to Send
                  </p>
                  <p className="text-xl font-bold text-emerald-700">
                    {formatCurrency(preview.totalAmount, preview.currency)}
                  </p>
                  {showFeeAdjustment && (
                    <p className="text-xs text-slate-500">
                      Commission:{" "}
                      {formatCurrency(
                        preview.totalBaseEligible,
                        preview.currency
                      )}{" "}
                      (50/50 adjusted)
                    </p>
                  )}
                </div>

                <div className="space-y-1 text-xs text-slate-600">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Applied Rules
                  </p>
                  <p>
                    Min threshold:{" "}
                    {formatCurrency(
                      preview.minimumPayoutThreshold,
                      preview.currency
                    )}
                  </p>
                  <p>Hold period: {preview.holdPeriodDays} day(s)</p>
                  {preview.provider === "tremendous" && (
                    <p>Fees: {feeModeLabel[preview.tremendousFeeMode]}</p>
                  )}
                </div>
              </div>

              {/* Notices */}
              {preview.recipientCount > 0 &&
                preview.environment === "production" && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      This will send real funds immediately from your connected{" "}
                      <strong>{providerLabel}</strong> balance.
                    </span>
                  </div>
                )}

              {preview.skippedInFlightCount > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-800">
                  <Info className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    {preview.skippedInFlightCount} eligible affiliate(s) are
                    excluded because they already have an in-flight or unclaimed
                    payout.
                  </span>
                </div>
              )}

              {/* Empty State */}
              {preview.recipientCount === 0 ? (
                <div className="rounded-lg border border-dashed py-10 px-4 text-center text-sm text-muted-foreground">
                  {preview.skippedInFlightCount > 0
                    ? `No new affiliates ready right now—${preview.skippedInFlightCount} eligible affiliate(s) already have an in-flight payout.`
                    : `No eligible affiliates meet the minimum payout threshold, hold period, and connected ${providerLabel} email requirements.`}
                </div>
              ) : (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Affiliates to Pay ({preview.recipientCount})
                  </h4>

                  {/* Mobile Stacked Cards (< md) */}
                  <div className="space-y-2.5 md:hidden">
                    {preview.items.map((item) => (
                      <div
                        key={item.affiliateId}
                        className="rounded-lg border bg-white p-3 space-y-1.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {item.name || item.email}
                            </p>
                            {item.name && (
                              <p className="text-[11px] text-slate-500 break-all">
                                {item.email}
                              </p>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-semibold text-emerald-700 whitespace-nowrap">
                              {formatCurrency(item.amount, item.currency)}
                            </p>
                            {showFeeAdjustment &&
                              item.amount !== item.baseEligible && (
                                <p className="text-[10px] text-slate-500 whitespace-nowrap">
                                  Earned:{" "}
                                  {formatCurrency(
                                    item.baseEligible,
                                    item.currency
                                  )}
                                </p>
                              )}
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-600 border-t pt-1.5 break-all">
                          {providerLabel}:{" "}
                          <span className="font-medium text-slate-800">
                            {item.recipientEmail}
                          </span>
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table (md+) */}
                  <div className="hidden md:block overflow-x-auto rounded-lg border">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-500 border-b">
                        <tr>
                          <th className="px-3 py-2 text-left font-semibold whitespace-nowrap">
                            Affiliate
                          </th>
                          <th className="px-3 py-2 text-left font-semibold whitespace-nowrap">
                            {providerLabel} Email
                          </th>
                          {showFeeAdjustment && (
                            <th className="px-3 py-2 text-right font-semibold whitespace-nowrap">
                              Earned
                            </th>
                          )}
                          <th className="px-3 py-2 text-right font-semibold whitespace-nowrap">
                            Payout Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {preview.items.map((item) => (
                          <tr
                            key={item.affiliateId}
                            className="hover:bg-slate-50/60"
                          >
                            <td className="px-3 py-2.5">
                              <div className="font-medium text-slate-900">
                                {item.name || item.email}
                              </div>
                              {item.name && (
                                <div className="text-[11px] text-slate-500">
                                  {item.email}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-slate-700 break-all">
                              {item.recipientEmail}
                            </td>
                            {showFeeAdjustment && (
                              <td className="px-3 py-2.5 text-right text-slate-500 whitespace-nowrap">
                                {formatCurrency(
                                  item.baseEligible,
                                  item.currency
                                )}
                              </td>
                            )}
                            <td className="px-3 py-2.5 text-right font-semibold text-emerald-700 whitespace-nowrap">
                              {formatCurrency(item.amount, item.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Pinned Footer */}
        <div className="shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 border-t px-4 py-3 sm:px-6 bg-background">
          <div className="text-xs text-muted-foreground text-center sm:text-left">
            {preview && preview.recipientCount > 0 ? (
              <>
                Total:{" "}
                <strong className="text-foreground">
                  {formatCurrency(preview.totalAmount, preview.currency)}
                </strong>{" "}
                to {preview.recipientCount}{" "}
                {preview.recipientCount === 1 ? "affiliate" : "affiliates"}
              </>
            ) : (
              "\u00A0"
            )}
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              disabled={isPaying}
              onClick={() => handleOpenChange(false)}
              className="flex-1 sm:flex-none"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!canConfirm || isPaying}
              onClick={() => provider && onConfirm(provider)}
              className="flex-1 sm:flex-none min-w-[150px]"
            >
              {isPaying ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                  Paying...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 mr-1.5" />
                  {preview && preview.recipientCount > 0
                    ? `Confirm & Pay ${formatCurrency(preview.totalAmount, preview.currency)}`
                    : "Confirm & Pay"}
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
