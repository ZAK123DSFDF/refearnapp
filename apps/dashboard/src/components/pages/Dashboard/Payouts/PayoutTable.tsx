"use client"

import * as React from "react"
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronDown, Download, ExternalLink, Send, X, Zap } from "lucide-react"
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
import { Alert } from "@/components/arc/alert/alert"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { Checkbox } from "@/components/arc/checkbox/checkbox"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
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
import { api } from "@/lib/apiClient"
import { UnpaidMonth } from "@/lib/types/organization/unpaidMonth"
import { PayoutResult } from "@/lib/types/organization/payoutResult"
import { AffiliatePayout } from "@/lib/types/affiliate/affiliateStats"
import { ActionResult } from "@/lib/types/organization/response"
import { PayoutSortKeys } from "@/lib/types/organization/PayoutSortKeys"
import { buildTremendousCSV } from "@/lib/payout/tremendous"
import type { Currency, PayoutProvider } from "@/db/schema"
import { PayoutConfirmDialog } from "@/components/pages/Dashboard/Payouts/PayoutConfirmDialog"
import styles from "@/components/pages/Dashboard/org-dashboard.module.css"
import payoutStyles from "@/components/ui-custom/ui-chunk2.module.css"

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
      "No eligible unpaid commissions meet the minimum payout threshold, hold period, and payout email requirements.",
    maxCacheSize: 10,
  })

  function generatePaypalCSV(rows: any[]) {
    const header = "PayPal Email,Amount,Currency,Note\n"
    const csvRows = rows
      .filter((r) => r.unpaid > 0 && r.paypalEmail)
      .map((r) => {
        const currency = (r.currency ?? "USD") as Currency
        return `${r.paypalEmail},${Number(r.unpaid).toFixed(2)},${currency},${r.refId ?? ""}`
      })
    return header + csvRows.join("\n")
  }

  function generateTremendousCSV(rows: any[]) {
    return buildTremendousCSV(
      rows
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
              : generatePaypalCSV(enrichedRows)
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

  const viewOptions = [
    { value: "payouts", label: "Payouts" },
    {
      value: "eligibility",
      label: "Eligibility and fraud",
      accessory:
        flaggedOnPage > 0 ? (
          <Badge tone="danger" size="sm">
            {flaggedOnPage}
          </Badge>
        ) : undefined,
    },
    { value: "history", label: "Payout history" },
  ]

  return (
    <div className={styles.pageStack}>
      <header className={styles.headerRow}>
        <div className={styles.headerCopy}>
          <h1 className={styles.pageTitle}>Payouts</h1>
          <p className={styles.pageSubtitle}>
            Review eligible balances, run automated payouts, and track batches.
          </p>
        </div>
      </header>

      {activeErrors.length > 0 && (
        <div style={{ display: "grid", gap: 8 }}>
          {activeErrors.map((err) => (
            <Alert
              key={err.provider}
              tone="danger"
              title={`${err.provider} last payout error`}
            >
              {err.message}
            </Alert>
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
      />

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardHeaderCopy}>
            <h2 className={styles.cardTitle}>Payment records</h2>
            <p className={styles.cardMeta}>
              Filter by period, review risk flags, or export payout reports.
            </p>
          </div>
          {viewMode !== "history" && (
            <MonthSelect
              value={{ year: filters.year, month: filters.month }}
              onChange={(year, month) => setFilters({ year, month })}
              disabled={isUnpaidMode && selectedMonths.length > 0}
              affiliate={false}
            />
          )}
        </div>

        <div className={payoutStyles.payoutControlsRow}>
          <SegmentedControl
            label="Payout view"
            options={viewOptions}
            value={viewMode}
            onValueChange={(v) => setViewMode(v as PayoutTableView)}
          />

          <div className={payoutStyles.payoutStatusLinks}>
            {isUnpaidMode && selectedMonths.length > 0 && (
              <span className={payoutStyles.selectedMonthsChip}>
                <span>Unpaid months ({selectedMonths.length})</span>
                <button
                  type="button"
                  onClick={clearUnpaidMonths}
                  aria-label="Clear selected unpaid months"
                  className={payoutStyles.chipClearBtn}
                >
                  <X size={13} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </span>
            )}

            {canManageAutomation && (
              <>
                {showTremendous &&
                  (tremendousStatusLoading ? (
                    <Skeleton lines={1} label="Loading Tremendous status" />
                  ) : (
                    <Link
                      href={
                        tremendousConnected
                          ? `/organization/${orgId}/dashboard/settings#payout-automation`
                          : `/organization/${orgId}/dashboard/integration`
                      }
                      className={`${payoutStyles.statusLinkChip} ${
                        tremendousConnected &&
                        tremendousStatus.autoPayoutEnabled
                          ? payoutStyles.statusLinkActive
                          : ""
                      }`}
                    >
                      <Zap size={12} strokeWidth={1.75} aria-hidden="true" />
                      {tremendousConnected
                        ? `Tremendous auto: ${tremendousStatus.autoPayoutEnabled ? "On" : "Off"}`
                        : "Connect Tremendous"}
                    </Link>
                  ))}

                {showPaypal &&
                  (paypalStatusLoading ? (
                    <Skeleton lines={1} label="Loading PayPal status" />
                  ) : (
                    <Link
                      href={
                        paypalConnected
                          ? `/organization/${orgId}/dashboard/settings#payout-automation`
                          : `/organization/${orgId}/dashboard/integration`
                      }
                      className={`${payoutStyles.statusLinkChip} ${
                        paypalConnected && paypalStatus.autoPayoutEnabled
                          ? payoutStyles.statusLinkActive
                          : ""
                      }`}
                    >
                      <Zap size={12} strokeWidth={1.75} aria-hidden="true" />
                      {paypalConnected
                        ? `PayPal auto: ${paypalStatus.autoPayoutEnabled ? "On" : "Off"}`
                        : "Connect PayPal"}
                    </Link>
                  ))}
              </>
            )}
          </div>
        </div>

        {viewMode === "history" ? (
          <PayoutHistoryPanel orgId={orgId} isTeam={isTeam} />
        ) : (
          <div className={payoutStyles.payoutTableControls}>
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
                <div className={payoutStyles.pendingCheckBox}>
                  <Checkbox
                    id="pending-only"
                    label="Pending only"
                    checked={filters.pendingOnly}
                    onCheckedChange={(checked) =>
                      setFilters({ pendingOnly: checked === true })
                    }
                  />
                </div>
              }
              onEmailChange={(email) =>
                setFilters({ email: email || undefined })
              }
              affiliate={false}
              table={table}
            />

            <div className={payoutStyles.payoutActionBar}>
              <div className={payoutStyles.actionGroup}>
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

              <div className={payoutStyles.actionGroup}>
                <FeatureDemo
                  videoId="91532e767a2a4111baf074db8a948f8c"
                  title="Payouts walkthrough"
                  description="Learn how to manage and export your payments."
                  affiliate={affiliate}
                />

                {(showTremendous || showPaypal) && (
                  <CsvUploadPopover orgId={orgId} isTeam={isTeam} />
                )}

                {(showTremendous || showPaypal) && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant={
                          !anyPayoutStatusLoading && connectedPayNowCount === 0
                            ? "primary"
                            : "secondary"
                        }
                        loading={isExportPending}
                      >
                        <Download
                          size={15}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        Manual CSV
                        <ChevronDown
                          size={14}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      {showTremendous && (
                        <>
                          <DropdownMenuLabel>Tremendous</DropdownMenuLabel>
                          <DropdownMenuItem
                            disabled={isExportPending}
                            onSelect={() => handleExport("tremendous")}
                          >
                            <Download
                              size={14}
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            Download Tremendous CSV
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={handleOpenTremendous}>
                            <ExternalLink
                              size={14}
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            Open Tremendous
                          </DropdownMenuItem>
                        </>
                      )}

                      {showTremendous && showPaypal && (
                        <DropdownMenuSeparator />
                      )}

                      {showPaypal && (
                        <>
                          <DropdownMenuLabel>PayPal</DropdownMenuLabel>
                          <DropdownMenuItem
                            disabled={isExportPending}
                            onSelect={() => handleExport("paypal")}
                          >
                            <Download
                              size={14}
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            Download PayPal CSV
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={
                              createExportPayoutMutation.isPending ||
                              createExportPayoutsBulkMutation.isPending
                            }
                            onSelect={handleMassPayout}
                          >
                            <ExternalLink
                              size={14}
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            Open PayPal Mass Payout
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}

                {!anyPayoutStatusLoading &&
                  connectedPayNowCount === 1 &&
                  showTremendousPayNow && (
                    <Button
                      type="button"
                      loading={tremendousPayNowMutation.isPending}
                      disabled={!tremendousCampaignId}
                      onClick={() => setConfirmProvider("tremendous")}
                    >
                      <Send size={14} strokeWidth={1.75} aria-hidden="true" />
                      Pay via Tremendous
                    </Button>
                  )}

                {!anyPayoutStatusLoading &&
                  connectedPayNowCount === 1 &&
                  showPaypalPayNow && (
                    <Button
                      type="button"
                      loading={paypalPayNowMutation.isPending}
                      onClick={() => setConfirmProvider("paypal")}
                    >
                      <Send size={14} strokeWidth={1.75} aria-hidden="true" />
                      Pay via PayPal
                    </Button>
                  )}

                {!anyPayoutStatusLoading && connectedPayNowCount === 2 && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" loading={anyPayNowPending}>
                        <Send size={14} strokeWidth={1.75} aria-hidden="true" />
                        Pay now
                        <ChevronDown
                          size={14}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      <DropdownMenuLabel>
                        Automated API payouts
                      </DropdownMenuLabel>
                      <DropdownMenuItem
                        disabled={
                          !tremendousCampaignId ||
                          tremendousPayNowMutation.isPending
                        }
                        onSelect={() => setConfirmProvider("tremendous")}
                      >
                        <Send size={14} strokeWidth={1.75} aria-hidden="true" />
                        Pay via Tremendous
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={paypalPayNowMutation.isPending}
                        onSelect={() => setConfirmProvider("paypal")}
                      >
                        <Send size={14} strokeWidth={1.75} aria-hidden="true" />
                        Pay via PayPal
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </div>

            <div className={`${styles.tableScroll} ${payoutStyles.roomyTable}`}>
              <TableView
                isPending={isUnpaidMode ? pendingMonth || isPending : isPending}
                error={isUnpaidMode ? pendingMonthError || isError : isError}
                table={table}
                columns={columns}
                affiliate={affiliate}
                tableEmptyText="No affiliates found."
              />
            </div>

            <PaginationControls
              offset={filters.offset}
              hasNext={hasNext}
              tableDataLength={tableData.length}
              setFilters={setFilters}
            />
          </div>
        )}
      </section>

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
