"use client"

import * as React from "react"
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  ChevronDown,
  Download,
  ExternalLink,
  Loader2,
  Send,
  ShieldAlert,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  getTremendousAccountStatus,
  runTremendousPayoutNow,
} from "@/app/(organization)/organization/[orgId]/dashboard/payout/tremendousActions"
import {
  getPaypalAccountStatus,
  runPaypalPayoutNow,
} from "@/app/(organization)/organization/[orgId]/dashboard/payout/paypalActions"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Skeleton } from "@/components/ui/skeleton"
import {
  createAffiliatePayouts,
  createExportAffiliatePayouts,
  createExportAffiliatePayoutsBulk,
} from "@/app/(organization)/organization/[orgId]/dashboard/payout/action"
import {
  createTeamAffiliatePayouts,
  createTeamExportAffiliatePayouts,
  createTeamExportAffiliatePayoutsBulk,
} from "@/app/(organization)/organization/[orgId]/teams/dashboard/payout/action"
import MonthSelect from "@/components/ui-custom/MonthSelect"
import UnpaidSelect from "@/components/ui-custom/UnpaidPicker"
import { TableTop } from "@/components/ui-custom/TableTop"
import {
  PayoutColumns,
  PayoutTableView,
} from "@/components/pages/Dashboard/Payouts/PayoutColumns"
import PaginationControls from "@/components/ui-custom/PaginationControls"
import { AppDialog } from "@/components/ui-custom/AppDialog"
import CsvUploadPopover from "@/components/ui-custom/CsvUpload"
import { TableView } from "@/components/ui-custom/TableView"
import { FeatureDemo } from "@/components/ui-custom/FeatureDemo"
import { SyncNotice } from "@/components/ui-custom/SyncNotice"
import { useCustomToast } from "@/components/ui-custom/ShowCustomToast"
import { PayoutHistoryPanel } from "@/components/pages/Dashboard/Payouts/PayoutHistoryPanel"
import { AffiliateAnalysisDialog } from "@/components/pages/Dashboard/Affiliates/AffiliateAnalysisDialog"
import { useQueryFilter } from "@/hooks/useQueryFilter"
import { useVerifyTeamSession } from "@/hooks/useVerifyTeamSession"
import { useAppMutation } from "@/hooks/useAppMutation"
import { useAppQuery } from "@/hooks/useAppQuery"
import { useAppTable } from "@/hooks/useAppTable"
import { useCachedValidation } from "@/hooks/useCachedValidation"
import { getNormalizedMonths } from "@/util/Months"
import { ExchangeRate } from "@/util/ExchangeRate"
import { api } from "@/lib/apiClient"
import { cn } from "@/lib/utils"
import { UnpaidMonth } from "@/lib/types/organization/unpaidMonth"
import { PayoutResult } from "@/lib/types/organization/payoutResult"
import { AffiliatePayout } from "@/lib/types/affiliate/affiliateStats"
import { ActionResult } from "@/lib/types/organization/response"
import { PayoutSortKeys } from "@/lib/types/organization/PayoutSortKeys"
import { buildTremendousCSV } from "@/lib/payout/tremendous"
import type { Currency, PayoutProvider } from "@/db/schema"
import { PayoutConfirmDialog } from "@/components/pages/Dashboard/Payouts/PayoutConfirmDialog"

interface AffiliatesTablePayoutProps {
  orgId: string
  affiliate: boolean
  isTeam?: boolean
  enabledProviders?: PayoutProvider[]
}

export default function PayoutTable({
  orgId,
  affiliate = false,
  isTeam = false,
  enabledProviders = ["tremendous"],
}: AffiliatesTablePayoutProps) {
  useVerifyTeamSession(orgId, isTeam)
  const showTremendous = enabledProviders.includes("tremendous")
  const showPaypal = enabledProviders.includes("paypal")

  const [, setMonthYear] = useState<{ month?: number; year?: number }>({})
  const [unpaidMonths, setUnpaidMonths] = useState<UnpaidMonth[]>([])
  const [selectedMonths, setSelectedMonths] = useState<UnpaidMonth[]>([])
  const [isUnpaidMode, setIsUnpaidMode] = useState(false)
  const [unpaidOpen, setUnpaidOpen] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [viewMode, setViewMode] = useState<PayoutTableView>("payouts")
  const [analysisAffiliateId, setAnalysisAffiliateId] = useState<string | null>(
    null
  )
  const [confirmProvider, setConfirmProvider] = useState<PayoutProvider | null>(
    null
  )
  const { filters, setFilters } = useQueryFilter<PayoutSortKeys>()
  const { showCustomToast } = useCustomToast()

  const queryClient = useQueryClient()
  const canManageAutomation = !affiliate && !isTeam

  const { data: tremendousStatus, isPending: isTremendousPending } = useQuery({
    queryKey: ["tremendous-status", orgId],
    enabled: canManageAutomation && showTremendous && Boolean(orgId),
    queryFn: async () => {
      const res = await getTremendousAccountStatus(orgId)
      if (!res.ok) throw new Error(res.toast || res.error)
      return res.data
    },
  })

  const { data: paypalStatus, isPending: isPaypalPending } = useQuery({
    queryKey: ["paypal-status", orgId],
    enabled: canManageAutomation && showPaypal && Boolean(orgId),
    queryFn: async () => {
      const res = await getPaypalAccountStatus(orgId)
      if (!res.ok) throw new Error(res.toast || res.error)
      return res.data
    },
  })

  const tremendousStatusLoading =
    canManageAutomation &&
    showTremendous &&
    Boolean(orgId) &&
    isTremendousPending
  const paypalStatusLoading =
    canManageAutomation && showPaypal && Boolean(orgId) && isPaypalPending
  const anyPayoutStatusLoading = tremendousStatusLoading || paypalStatusLoading

  const invalidateAfterPayout = (
    providerKey: "tremendous-status" | "paypal-status"
  ) => {
    queryClient.invalidateQueries({ queryKey: [providerKey, orgId] })
    queryClient.invalidateQueries({ queryKey: ["payout-history", orgId] })
    queryClient.invalidateQueries({ queryKey: ["regular-payouts", orgId] })
    queryClient.invalidateQueries({ queryKey: ["unpaid-payouts", orgId] })
  }

  const tremendousPayNowMutation = useAppMutation(
    () => runTremendousPayoutNow(orgId),
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) {
          invalidateAfterPayout("tremendous-status")
          setConfirmProvider(null)
        }
      },
    }
  )

  const paypalPayNowMutation = useAppMutation(() => runPaypalPayoutNow(orgId), {
    affiliate: false,
    onSuccess: (res) => {
      if (res.ok) {
        invalidateAfterPayout("paypal-status")
        setConfirmProvider(null)
      }
    },
  })

  const tremendousConnected = tremendousStatus?.connected === true
  const tremendousCampaignId =
    tremendousStatus?.connected === true ? tremendousStatus.campaignId : null
  const paypalConnected = paypalStatus?.connected === true
  const showTremendousPayNow = canManageAutomation && tremendousConnected
  const showPaypalPayNow = canManageAutomation && paypalConnected
  const connectedPayNowCount =
    (showTremendousPayNow ? 1 : 0) + (showPaypalPayNow ? 1 : 0)
  const anyPayNowPending =
    tremendousPayNowMutation.isPending || paypalPayNowMutation.isPending
  const activeErrors = [
    tremendousConnected && tremendousStatus.lastPayoutError
      ? { provider: "Tremendous", message: tremendousStatus.lastPayoutError }
      : null,
    paypalConnected && paypalStatus.lastPayoutError
      ? { provider: "PayPal", message: paypalStatus.lastPayoutError }
      : null,
  ].filter(Boolean) as { provider: string; message: string }[]

  const createPayouts = isTeam
    ? createTeamAffiliatePayouts
    : createAffiliatePayouts
  const createExportPayout = isTeam
    ? createTeamExportAffiliatePayouts
    : createExportAffiliatePayouts
  const createExportPayoutsBulk = isTeam
    ? createTeamExportAffiliatePayoutsBulk
    : createExportAffiliatePayoutsBulk

  const createExportPayoutMutation = useAppMutation(createExportPayout, {
    affiliate,
    disableSuccessToast: true,
  })
  const createExportPayoutsBulkMutation = useAppMutation(
    createExportPayoutsBulk,
    {
      affiliate,
      disableSuccessToast: true,
    }
  )
  const createPayoutMutation = useAppMutation(createPayouts, {
    affiliate,
    disableSuccessToast: true,
  })

  const normalizedMonths = getNormalizedMonths(
    isUnpaidMode,
    selectedMonths,
    filters
  )

  const {
    data: unpaidPayouts,
    error: isErrorUnpaid,
    isPending: isPendingUnpaid,
  } = useAppQuery(
    [
      "unpaid-payouts",
      orgId,
      selectedMonths,
      filters.orderBy,
      filters.orderDir,
      filters.offset,
      filters.email,
      filters.pendingOnly,
    ],
    (id, query) =>
      isTeam
        ? api.organization.teams.dashboard.payout.affiliateBulkPayout([
            id,
            query,
          ])
        : api.organization.dashboard.payout.affiliateBulkPayout([id, query]),
    [
      orgId,
      {
        mode: "TABLE",
        months: selectedMonths,
        orderBy: filters.orderBy,
        orderDir: filters.orderDir,
        offset: filters.offset,
        email: filters.email,
        pendingOnly: filters.pendingOnly,
      },
    ] as const,
    {
      enabled: !!(
        !affiliate &&
        isUnpaidMode &&
        (selectedMonths.length > 0 ||
          filters.year ||
          filters.month ||
          filters.orderBy ||
          filters.orderDir ||
          filters.offset ||
          filters.email ||
          filters.pendingOnly)
      ),
    }
  )

  const {
    data: regularPayouts,
    error: regularError,
    isPending: isPendingRegular,
  } = useAppQuery(
    [
      "regular-payouts",
      orgId,
      filters.year,
      filters.month,
      filters.orderBy,
      filters.orderDir,
      filters.offset,
      filters.email,
      filters.pendingOnly,
    ],
    (id, query) =>
      isTeam
        ? api.organization.teams.dashboard.payout.affiliatePayout([id, query])
        : api.organization.dashboard.payout.affiliatePayout([id, query]),
    [
      orgId,
      {
        mode: "TABLE",
        year: filters.year,
        month: filters.month,
        orderBy: filters.orderBy,
        orderDir: filters.orderDir,
        offset: filters.offset,
        email: filters.email,
        pendingOnly: filters.pendingOnly,
      },
    ] as const,
    { enabled: !!(!affiliate && orgId) && !isUnpaidMode }
  )

  const {
    data: unpaidMonthData,
    error: pendingMonthError,
    isPending: pendingMonth,
  } = useAppQuery(
    ["unpaid-months", orgId],
    (id) =>
      isTeam
        ? api.organization.teams.dashboard.payout.unpaidMonths([id])
        : api.organization.dashboard.payout.unpaidMonths([id]),
    [orgId] as const,
    { enabled: !affiliate && unpaidOpen }
  )

  useEffect(() => {
    if (unpaidMonthData) {
      setUnpaidMonths(unpaidMonthData)
    }
  }, [unpaidMonthData])

  const payoutCache = useCachedValidation({
    id: "payout-export",
    orgId,
    affiliate: false,
    cacheDurationMs: 2 * 60 * 1000,
    showError: (msg) =>
      showCustomToast({
        type: "error",
        title: "Failed",
        description: msg,
        affiliate: false,
      }),
    errorMessage:
      "No eligible unpaid commissions meet the minimum payout threshold, hold period, and payout email requirements",
    maxCacheSize: 10,
  })

  async function generatePaypalCSV(tableData: any[]) {
    const header = "PayPal Email,Amount,Currency,Note\n"
    const rows = await Promise.all(
      tableData
        .filter((r) => r.unpaid > 0 && r.paypalEmail)
        .map(async (r) => {
          const rate = await ExchangeRate(r.currency)
          const amountUSD = r.unpaid / rate
          return `${r.paypalEmail},${amountUSD.toFixed(2)},USD,${r.refId ?? ""}`
        })
    )
    return header + rows.join("\n")
  }

  function generateTremendousCSV(tableData: any[]) {
    return buildTremendousCSV(
      tableData
        .filter((r) => r.unpaid > 0 && r.tremendousEmail)
        .map((r) => ({
          recipientName: r.name ?? "",
          recipientEmail: r.tremendousEmail,
          amount: r.unpaid,
          currency: (r.currency ?? "USD") as Currency,
        }))
    )
  }

  const downloadCSV = (csv: string, prefix: PayoutProvider) => {
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url

    const today = new Date()
    const ts = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}_${String(today.getHours()).padStart(2, "0")}${String(today.getMinutes()).padStart(2, "0")}${String(today.getSeconds()).padStart(2, "0")}`
    a.download = `${prefix}_payouts_${ts}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const getSelectedMonths = (): { year: number; month: number }[] => {
    if (isUnpaidMode) {
      return normalizedMonths.map((m) => ({
        year: m.year,
        month: m.month ?? 0,
      }))
    }
    if (filters.year) {
      return [{ year: filters.year, month: filters.month ?? 0 }]
    }
    return []
  }

  const buildPayoutKey = (
    months: { year: number; month: number }[],
    unpaidMode: boolean,
    provider: PayoutProvider
  ) => {
    const serialized = months
      .map((m) => `${m.year}-${m.month}`)
      .sort()
      .join("|")
    return `provider:${provider}|mode:${unpaidMode ? "unpaid" : "regular"}|months:${serialized}`
  }

  const createRefAndDownloadCSV = (
    res: ActionResult<PayoutResult<AffiliatePayout>>,
    months: { year: number; month: number }[],
    provider: PayoutProvider
  ) => {
    if (!res.ok || !res.data) return
    const items = res.data.rows.map((r) => ({
      affiliateId: r.id,
      amount: r.unpaid,
      currency: (r.currency ?? "USD") as Currency,
    }))
    createPayoutMutation.mutate(
      {
        orgId,
        affiliateIds: items.map((i) => i.affiliateId),
        isUnpaid: isUnpaidMode,
        months,
        provider,
        items,
      },
      {
        onSuccess: async (resPayout) => {
          if (!resPayout.ok || !resPayout.data) return
          const refMap = Object.fromEntries(
            resPayout.data.map((r) => [r.affiliateId, r.refId])
          )
          const enrichedRows = res.data.rows.map((row) => ({
            ...row,
            refId: refMap[row.id] ?? null,
          }))
          const csv =
            provider === "tremendous"
              ? generateTremendousCSV(enrichedRows)
              : await generatePaypalCSV(enrichedRows)
          downloadCSV(csv, provider)
        },
      }
    )
  }

  const runExportMutation = (
    params: {
      months: { year: number; month: number }[]
      provider: PayoutProvider
    },
    onSuccess: (res: ActionResult<PayoutResult<AffiliatePayout>>) => void
  ) => {
    if (isUnpaidMode) {
      createExportPayoutsBulkMutation.mutate(
        {
          orgId,
          months: params.months,
          orderBy: filters.orderBy,
          orderDir: filters.orderDir,
          email: filters.email,
          provider: params.provider,
        },
        { onSuccess }
      )
    } else {
      createExportPayoutMutation.mutate(
        {
          orgId,
          year: filters.year,
          month: filters.month,
          orderBy: filters.orderBy,
          orderDir: filters.orderDir,
          email: filters.email,
          provider: params.provider,
        },
        { onSuccess }
      )
    }
  }

  const handleExport = (provider: PayoutProvider) => {
    const months = getSelectedMonths()
    const key = buildPayoutKey(months, isUnpaidMode, provider)
    if (payoutCache.shouldSkip(key)) return
    runExportMutation({ months, provider }, (res) => {
      if (!res.ok || !res.data || res.data.rows.length === 0) {
        payoutCache.addFailedValue(key)
        return
      }
      createRefAndDownloadCSV(res, months, provider)
    })
  }

  const handleMassPayout = () => {
    const provider: PayoutProvider = "paypal"
    const months = getSelectedMonths()
    const isDev = process.env.NODE_ENV === "development"
    const baseUrl = isDev
      ? "https://www.sandbox.paypal.com/mep/payoutsweb"
      : "https://www.paypal.com/mep/payoutsweb"
    const key = buildPayoutKey(months, isUnpaidMode, provider)
    if (payoutCache.shouldSkip(key)) return
    runExportMutation({ months, provider }, (res) => {
      if (!res.ok || !res.data || res.data.rows.length === 0) {
        payoutCache.addFailedValue(key)
        return
      }
      window.open(baseUrl, "_blank")
    })
  }

  const handleOpenTremendous = () => {
    const isDev = process.env.NODE_ENV === "development"
    const baseUrl = isDev
      ? "https://testflight.tremendous.com"
      : "https://app.tremendous.com"
    window.open(baseUrl, "_blank")
  }

  const applyUnpaidMonths = () => {
    if (selectedMonths.length > 0) {
      setIsUnpaidMode(true)
      setMonthYear({})
    }
  }

  const clearUnpaidMonths = () => {
    setSelectedMonths([])
    setIsUnpaidMode(false)
    setMonthYear({})
  }

  const isPending = isUnpaidMode ? isPendingUnpaid : isPendingRegular
  const isError = isUnpaidMode ? isErrorUnpaid : regularError
  const payoutData = isUnpaidMode ? unpaidPayouts : regularPayouts
  const tableData = payoutData?.mode === "TABLE" ? payoutData.rows : []
  const hasNext = payoutData?.mode === "TABLE" ? payoutData.hasNext : false

  const flaggedOnPage = tableData.filter(
    (r) => (r.flaggedCount ?? 0) > 0 || (r.maxSuspicionScore ?? 0) >= 70
  ).length

  const columns = useMemo(
    () =>
      PayoutColumns(
        (id) => setAnalysisAffiliateId(id),
        viewMode,
        enabledProviders
      ),
    [viewMode, enabledProviders]
  )

  const { table } = useAppTable({
    data: tableData,
    columns,
    manualSorting: true,
    manualFiltering: true,
    manualPagination: true,
  })

  const isExportPending =
    createExportPayoutMutation.isPending ||
    createExportPayoutsBulkMutation.isPending ||
    createPayoutMutation.isPending

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Payments</h1>
          <p className="text-muted-foreground">Manage your payment records</p>
        </div>
      </div>
      {activeErrors.length > 0 && (
        <div className="space-y-2">
          {activeErrors.map((err) => (
            <div
              key={err.provider}
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                <strong>{err.provider} last payout error:</strong> {err.message}
              </span>
            </div>
          ))}
        </div>
      )}
      <AppDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onConfirm={() => setDialogOpen(false)}
        title="Action not available"
        description="At least one affiliate must have eligible unpaid commission and a payout email."
        affiliate={false}
        hideCloseIcon={true}
      />

      {/* Main Card */}
      <Card>
        <CardHeader className="flex flex-row items-center gap-4 md:justify-between">
          <CardTitle>Payment Records</CardTitle>
          {viewMode !== "history" && (
            <MonthSelect
              value={{ year: filters.year, month: filters.month }}
              onChange={(year, month) => setFilters({ year, month })}
              disabled={isUnpaidMode && selectedMonths.length > 0}
              affiliate={false}
            />
          )}
        </CardHeader>

        <CardContent className="space-y-0">
          {/* View Toggle Row (matches Affiliates page rhythm) */}
          <div className="border-b border-slate-100 mb-2 pb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border bg-muted/50 p-1 w-full sm:w-fit">
              <button
                type="button"
                onClick={() => setViewMode("payouts")}
                className={cn(
                  "h-8 rounded-md px-3 text-xs font-medium inline-flex items-center transition-colors whitespace-nowrap",
                  viewMode === "payouts"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Payouts
              </button>
              <button
                type="button"
                onClick={() => setViewMode("eligibility")}
                className={cn(
                  "h-8 rounded-md px-3 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap",
                  viewMode === "eligibility"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                Eligibility & Fraud
                {flaggedOnPage > 0 && (
                  <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700 leading-none">
                    {flaggedOnPage}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setViewMode("history")}
                className={cn(
                  "h-8 rounded-md px-3 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap",
                  viewMode === "history"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                Payout History
              </button>
            </div>

            {isUnpaidMode && selectedMonths.length > 0 && (
              <div className="inline-flex h-9 items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 text-xs font-medium text-blue-800 whitespace-nowrap">
                <span>Unpaid Months Selected ({selectedMonths.length})</span>
                <button
                  type="button"
                  onClick={clearUnpaidMonths}
                  aria-label="Clear selected unpaid months"
                  className="rounded-full p-0.5 text-blue-600 hover:bg-blue-100 hover:text-blue-900"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            {canManageAutomation && (
              <div className="flex flex-wrap items-center gap-2">
                {showTremendous &&
                  (tremendousStatusLoading ? (
                    <Skeleton className="h-7 w-36 rounded-full" />
                  ) : (
                    <Link
                      href={
                        tremendousConnected
                          ? `/organization/${orgId}/dashboard/settings#payout-automation`
                          : `/organization/${orgId}/dashboard/integration`
                      }
                      className={cn(
                        "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap",
                        tremendousConnected &&
                          tremendousStatus.autoPayoutEnabled
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      )}
                    >
                      <Zap className="h-3 w-3" />
                      {tremendousConnected
                        ? `Tremendous Auto: ${tremendousStatus.autoPayoutEnabled ? "On" : "Off"}`
                        : "Connect Tremendous"}
                    </Link>
                  ))}
                {showPaypal &&
                  (paypalStatusLoading ? (
                    <Skeleton className="h-7 w-32 rounded-full" />
                  ) : (
                    <Link
                      href={
                        paypalConnected
                          ? `/organization/${orgId}/dashboard/settings#payout-automation`
                          : `/organization/${orgId}/dashboard/integration`
                      }
                      className={cn(
                        "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap",
                        paypalConnected && paypalStatus.autoPayoutEnabled
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      )}
                    >
                      <Zap className="h-3 w-3" />
                      {paypalConnected
                        ? `PayPal Auto: ${paypalStatus.autoPayoutEnabled ? "On" : "Off"}`
                        : "Connect PayPal"}
                    </Link>
                  ))}
              </div>
            )}
          </div>

          {viewMode === "history" ? (
            <PayoutHistoryPanel orgId={orgId} isTeam={isTeam} />
          ) : (
            <>
              {/* Search / Sort / Pending Only / Columns */}
              <TableTop
                filters={{
                  orderBy: filters.orderBy,
                  orderDir: filters.orderDir,
                  email: filters.email,
                }}
                onOrderChange={(orderBy, orderDir) =>
                  setFilters({ orderBy, orderDir })
                }
                leftActions={<SyncNotice dataText="Clicks" />}
                rightActions={
                  <div className="flex h-9 items-center gap-2 rounded-md border bg-background px-3 whitespace-nowrap">
                    <Checkbox
                      id="pending-only"
                      checked={filters.pendingOnly}
                      onCheckedChange={(checked) =>
                        setFilters({ pendingOnly: checked === true })
                      }
                    />
                    <Label
                      htmlFor="pending-only"
                      className="text-sm font-medium leading-none cursor-pointer"
                    >
                      Pending Only
                    </Label>
                  </div>
                }
                onEmailChange={(email) =>
                  setFilters({ email: email || undefined })
                }
                affiliate={false}
                table={table}
              />

              {/* Aligned Action Bar (every control is h-9, clean spacing above table) */}
              <div className="flex flex-col gap-3 pb-4 mb-2 border-b border-slate-100 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <UnpaidSelect
                    months={unpaidMonths}
                    selection={selectedMonths}
                    setSelection={setSelectedMonths}
                    loading={pendingMonth}
                    error={pendingMonthError}
                    onApply={applyUnpaidMonths}
                    disabled={isUnpaidMode}
                    open={unpaidOpen}
                    setOpen={setUnpaidOpen}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <FeatureDemo
                    videoId="91532e767a2a4111baf074db8a948f8c"
                    title="Payouts Walkthrough"
                    description="Learn how to manage and export your payments."
                    affiliate={affiliate}
                  />

                  {(showTremendous || showPaypal) && (
                    <CsvUploadPopover orgId={orgId} isTeam={isTeam} />
                  )}

                  {/* Grouped Manual / CSV Dropdown */}
                  {(showTremendous || showPaypal) && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant={
                            !anyPayoutStatusLoading &&
                            connectedPayNowCount === 0
                              ? "default"
                              : "outline"
                          }
                          disabled={isExportPending}
                          className="h-9 whitespace-nowrap shrink-0"
                        >
                          {isExportPending ? (
                            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                          ) : (
                            <Download className="w-4 h-4 mr-1.5" />
                          )}
                          Manual / CSV
                          <ChevronDown className="w-4 h-4 ml-1.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56">
                        {showTremendous && (
                          <>
                            <DropdownMenuLabel className="text-xs text-muted-foreground">
                              Tremendous
                            </DropdownMenuLabel>
                            <DropdownMenuItem
                              disabled={isExportPending}
                              onSelect={() => handleExport("tremendous")}
                            >
                              <Download className="w-4 h-4 mr-2" />
                              Download Tremendous CSV
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={handleOpenTremendous}>
                              <ExternalLink className="w-4 h-4 mr-2" />
                              Open Tremendous
                            </DropdownMenuItem>
                          </>
                        )}

                        {showTremendous && showPaypal && (
                          <DropdownMenuSeparator />
                        )}

                        {showPaypal && (
                          <>
                            <DropdownMenuLabel className="text-xs text-muted-foreground">
                              PayPal
                            </DropdownMenuLabel>
                            <DropdownMenuItem
                              disabled={isExportPending}
                              onSelect={() => handleExport("paypal")}
                            >
                              <Download className="w-4 h-4 mr-2" />
                              Download PayPal CSV
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={
                                createExportPayoutMutation.isPending ||
                                createExportPayoutsBulkMutation.isPending
                              }
                              onSelect={handleMassPayout}
                            >
                              <ExternalLink className="w-4 h-4 mr-2" />
                              Open PayPal Mass Payout
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}

                  {/* Pay Now: skeleton while loading, single button if 1 connected, dropdown if both */}
                  {anyPayoutStatusLoading && (
                    <Skeleton className="h-9 w-32 rounded-md shrink-0" />
                  )}

                  {!anyPayoutStatusLoading &&
                    connectedPayNowCount === 1 &&
                    showTremendousPayNow && (
                      <Button
                        type="button"
                        onClick={() => setConfirmProvider("tremendous")}
                        disabled={
                          !tremendousCampaignId ||
                          tremendousPayNowMutation.isPending
                        }
                        className="h-9 whitespace-nowrap shrink-0"
                      >
                        {tremendousPayNowMutation.isPending ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                            Paying...
                          </>
                        ) : (
                          <>
                            <Send className="w-4 h-4 mr-1.5" />
                            Pay Now via Tremendous
                          </>
                        )}
                      </Button>
                    )}

                  {!anyPayoutStatusLoading &&
                    connectedPayNowCount === 1 &&
                    showPaypalPayNow && (
                      <Button
                        type="button"
                        onClick={() => setConfirmProvider("paypal")}
                        disabled={paypalPayNowMutation.isPending}
                        className="h-9 whitespace-nowrap shrink-0"
                      >
                        {paypalPayNowMutation.isPending ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                            Paying...
                          </>
                        ) : (
                          <>
                            <Send className="w-4 h-4 mr-1.5" />
                            Pay Now via PayPal
                          </>
                        )}
                      </Button>
                    )}

                  {!anyPayoutStatusLoading && connectedPayNowCount === 2 && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          disabled={anyPayNowPending}
                          className="h-9 whitespace-nowrap shrink-0"
                        >
                          {anyPayNowPending ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                              Paying...
                            </>
                          ) : (
                            <>
                              <Send className="w-4 h-4 mr-1.5" />
                              Pay Now
                              <ChevronDown className="w-4 h-4 ml-1.5" />
                            </>
                          )}
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56">
                        <DropdownMenuLabel className="text-xs text-muted-foreground">
                          Automated API Payouts
                        </DropdownMenuLabel>
                        <DropdownMenuItem
                          disabled={
                            !tremendousCampaignId ||
                            tremendousPayNowMutation.isPending
                          }
                          onSelect={() => setConfirmProvider("tremendous")}
                        >
                          {tremendousPayNowMutation.isPending ? (
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          ) : (
                            <Send className="w-4 h-4 mr-2" />
                          )}
                          Pay via Tremendous
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={paypalPayNowMutation.isPending}
                          onSelect={() => setConfirmProvider("paypal")}
                        >
                          {paypalPayNowMutation.isPending ? (
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          ) : (
                            <Send className="w-4 h-4 mr-2" />
                          )}
                          Pay via PayPal
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </div>

              {/* Table */}
              <div className="pt-2">
                {isUnpaidMode ? (
                  <TableView
                    table={table}
                    error={pendingMonthError || isError}
                    affiliate={affiliate}
                    columns={columns}
                    isPending={pendingMonth || isPending}
                    tableEmptyText="No Affiliates found."
                  />
                ) : (
                  <TableView
                    isPending={isPending}
                    error={isError}
                    table={table}
                    columns={columns}
                    affiliate={affiliate}
                    tableEmptyText="No Affiliates found."
                  />
                )}
              </div>

              <PaginationControls
                offset={filters.offset}
                hasNext={hasNext}
                tableDataLength={tableData.length}
                setFilters={setFilters}
              />
            </>
          )}
        </CardContent>
      </Card>

      <AffiliateAnalysisDialog
        orgId={orgId}
        affiliateId={analysisAffiliateId}
        isTeam={isTeam}
        currency={tableData[0]?.currency ?? "USD"}
        onOpenChange={(open) => !open && setAnalysisAffiliateId(null)}
      />
      <PayoutConfirmDialog
        orgId={orgId}
        provider={confirmProvider}
        isPaying={anyPayNowPending}
        onConfirm={(p) => {
          if (p === "tremendous") tremendousPayNowMutation.mutate()
          else paypalPayNowMutation.mutate()
        }}
        onOpenChange={(open) => {
          if (!open) setConfirmProvider(null)
        }}
      />
    </div>
  )
}
