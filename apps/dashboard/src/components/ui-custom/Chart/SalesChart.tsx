"use client"

import React, { useEffect, useMemo, useState } from "react"
import { useAtomValue } from "jotai"
import { Alert } from "@/components/arc/alert/alert"
import {
  BarChart,
  type BarChartDatum,
} from "@/components/arc/bar-chart/bar-chart"
import { EmptyState } from "@/components/arc/empty-state/empty-state"
import {
  LineChart,
  type LineChartDatum,
} from "@/components/arc/line-chart/line-chart"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { DashboardThemeCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardThemeCustomizationOptions"
import { ChartCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/ChartCustomizationOptions"
import { useQueryFilter } from "@/hooks/useQueryFilter"
import { useDashboardCard } from "@/hooks/useDashboardCard"
import { dummyChartData } from "@/lib/types/analytics/dummyChartData"
import {
  chartCustomizationAtom,
  dashboardThemeCustomizationAtom,
} from "@/store/DashboardCustomizationAtom"
import { useAppQuery } from "@/hooks/useAppQuery"
import { previewSimulationAtom } from "@/store/PreviewSimulationAtom"
import { useVerifyTeamSession } from "@/hooks/useVerifyTeamSession"
import { useVerifyAffiliateSession } from "@/hooks/useVerifyAffiliateSession"
import { formatCurrency } from "@/util/Formatter"
import { api } from "@/lib/apiClient"
import affStyles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"

interface ChartDailyMetricsProps {
  orgId: string
  affiliate: boolean
  isPreview?: boolean
  isTeam?: boolean
}

const chartViewOptions = [
  { value: "line", label: "Trend" },
  { value: "bar", label: "Bars" },
]

function shortDate(iso: string) {
  const parts = iso.split("-").map(Number)
  if (parts.length !== 3) return iso
  const d = new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!))
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  })
}

export function ChartDailyMetrics({
  orgId,
  affiliate = false,
  isPreview = false,
  isTeam = false,
}: ChartDailyMetricsProps) {
  const previewSimulation = useAtomValue(previewSimulationAtom)
  useVerifyTeamSession(orgId, isTeam)
  useVerifyAffiliateSession(orgId, affiliate, isPreview)
  const { filters } = useQueryFilter()
  const [chartView, setChartView] = useState<"line" | "bar">("line")
  const dashboardCardStyle = useDashboardCard(affiliate)

  const {
    data: affiliateSearchData,
    error: affiliateSearchError,
    isPending: affiliateSearchPending,
  } = useAppQuery(
    ["affiliate-kpi-time-series", orgId, filters.startDate, filters.endDate],
    (id, y, m, s, e) =>
      api.affiliate.dashboard.analytics.timeSeries([id, y, m, s, e]),
    [orgId, undefined, undefined, filters.startDate, filters.endDate] as const,
    { enabled: !!(affiliate && orgId && !isPreview) }
  )

  const { data: currency = "USD" } = useAppQuery(
    ["org-currency", orgId],
    (id) => api.organization.currency([id]),
    [orgId] as const,
    { enabled: !!orgId }
  )

  const {
    data: organizationSearchData,
    error: organizationSearchError,
    isPending: organizationSearchPending,
  } = useAppQuery(
    [
      isTeam ? "team-time-series" : "organization-time-series",
      orgId,
      filters.startDate,
      filters.endDate,
    ],
    (id, y, m, s, e) =>
      isTeam
        ? api.organization.teams.dashboard.analytics.timeSeries([
            id,
            y,
            m,
            s,
            e,
          ])
        : api.organization.dashboard.analytics.timeSeries([id, y, m, s, e]),
    [orgId, undefined, undefined, filters.startDate, filters.endDate] as const,
    { enabled: !!(!affiliate && orgId && !isPreview) }
  )

  const [previewLoading, setPreviewLoading] = useState(isPreview)
  useEffect(() => {
    if (isPreview) {
      const timer = setTimeout(() => setPreviewLoading(false), 900)
      return () => clearTimeout(timer)
    }
  }, [isPreview])

  const chartCustom = useAtomValue(chartCustomizationAtom)
  const { cardHeaderDescriptionTextColor, cardHeaderPrimaryTextColor } =
    useAtomValue(dashboardThemeCustomizationAtom)

  const isLoading = affiliate
    ? (isPreview && (previewLoading || previewSimulation === "loading")) ||
      (!isPreview && affiliateSearchPending)
    : (isPreview && (previewLoading || previewSimulation === "loading")) ||
      (!isPreview && organizationSearchPending)

  const isError = affiliate
    ? (isPreview && previewSimulation === "error") || affiliateSearchError
    : (isPreview && previewSimulation === "error") || organizationSearchError

  const errorMessage = affiliate
    ? String(affiliateSearchError || "Please try again later.")
    : String(organizationSearchError || "Please try again later.")

  const normalizedRows = useMemo(() => {
    if (previewSimulation === "empty" && isPreview) return []
    const source = isPreview
      ? dummyChartData
      : ((affiliate ? affiliateSearchData : organizationSearchData) ?? [])
    return source.map((item: any) => ({
      date: String(item.createdAt),
      visits: Number(item.visitors ?? 0),
      signups: Number(item.signups ?? 0),
      sales: Number(item.sales ?? 0),
      amount: Number(item.amount ?? 0),
      commission: Number(item.commission ?? 0),
      clickToSignupRate: Number(item.clickToSignupRate ?? 0),
      signupToPaidRate: Number(item.signupToPaidRate ?? 0),
    }))
  }, [
    affiliate,
    affiliateSearchData,
    isPreview,
    organizationSearchData,
    previewSimulation,
  ])

  const styles = affiliate ? affStyles : orgStyles

  const periodLabel =
    filters.startDate && filters.endDate
      ? `${shortDate(filters.startDate)} to ${shortDate(filters.endDate)}`
      : "Last 30 days"

  const lineData: LineChartDatum[] = normalizedRows.map((row) => {
    const label = shortDate(row.date)
    return {
      key: row.date,
      label,
      axisLabel: label,
      values: {
        amount: row.amount,
        commission: row.commission,
        visits: row.visits,
        signups: row.signups,
      },
    }
  })

  const barData: BarChartDatum[] = normalizedRows.map((row) => {
    const label = shortDate(row.date)
    return {
      key: row.date,
      label,
      axisLabel: label,
      value: row.amount,
    }
  })

  const lineSeries = affiliate
    ? [
        {
          key: "amount",
          label: `Commission (${currency})`,
          color: chartCustom.chartQuaternaryColor || undefined,
        },
        {
          key: "visits",
          label: "Clicks",
          dashed: true,
          area: false,
          color: chartCustom.chartPrimaryColor || undefined,
        },
        {
          key: "signups",
          label: "Signups",
          area: false,
          color: chartCustom.chartTertiaryColor || undefined,
        },
      ]
    : [
        {
          key: "amount",
          label: `Revenue (${currency})`,
          color: chartCustom.chartQuaternaryColor || undefined,
        },
        {
          key: "commission",
          label: `Commission (${currency})`,
          area: false,
          color: chartCustom.chartSecondaryColor || undefined,
        },
        {
          key: "visits",
          label: "Clicks",
          dashed: true,
          area: false,
          color: chartCustom.chartPrimaryColor || undefined,
        },
        {
          key: "signups",
          label: "Signups",
          area: false,
          color: chartCustom.chartTertiaryColor || undefined,
        },
      ]

  return (
    <article
      className={`${styles.card} ${isPreview ? affStyles.cardWithPreview : ""}`}
      style={dashboardCardStyle}
    >
      <header className={styles.cardHeader}>
        <div className={styles.cardHeaderCopy}>
          <div className={styles.inlineControl}>
            <h2
              className={styles.cardTitle}
              style={{ color: cardHeaderPrimaryTextColor || undefined }}
            >
              Performance over time
            </h2>
            {isPreview && (
              <DashboardThemeCustomizationOptions
                name="cardHeaderPrimaryTextColor"
                buttonSize="w-4 h-4"
              />
            )}
          </div>
          <p
            className={styles.cardMeta}
            style={{ color: cardHeaderDescriptionTextColor || undefined }}
          >
            {periodLabel}
          </p>
        </div>

        <SegmentedControl
          label="Chart style"
          options={chartViewOptions}
          value={chartView}
          onValueChange={(next) => setChartView(next as "line" | "bar")}
        />
      </header>

      <div className={affStyles.chartBody}>
        {isLoading ? (
          <Skeleton lines={6} label="Loading performance chart" />
        ) : isError ? (
          <Alert tone="danger" title="Could not load chart data">
            {errorMessage}
          </Alert>
        ) : normalizedRows.length === 0 ? (
          <EmptyState
            title="No activity in this range"
            description={
              affiliate
                ? "Share your tracking link or pick a wider date range."
                : "Activity will appear once your links receive traffic."
            }
          />
        ) : chartView === "line" ? (
          <LineChart
            label={
              affiliate
                ? "Commission, clicks, and signups over time"
                : "Revenue, commission, clicks, and signups over time"
            }
            data={lineData}
            series={lineSeries}
            height={240}
            formatValue={(value, s) =>
              s.key === "amount" || s.key === "commission"
                ? formatCurrency(value, currency)
                : Math.round(value).toLocaleString("en-US")
            }
          />
        ) : (
          <BarChart
            label={affiliate ? "Commission earned" : "Attributed revenue"}
            period={periodLabel}
            data={barData}
            averageLabel="Average"
            valueLabel={affiliate ? "Commission" : "Revenue"}
            categoryLabel="Date"
            height={240}
            formatValue={(value) => formatCurrency(value, currency)}
          />
        )}
      </div>

      {isPreview && (
        <div className={affStyles.previewBottomLeft}>
          <ChartCustomizationOptions triggerSize="w-5 h-5" dropdownSize="sm" />
        </div>
      )}
    </article>
  )
}
