"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  Area,
  AreaChart,
  CartesianGrid,
  XAxis,
  ResponsiveContainer,
} from "recharts"
import { useAtomValue } from "jotai"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"
import MonthSelect from "@/components/ui-custom/MonthSelect"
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
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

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
  const { filters, setFilters } = useQueryFilter(
    affiliate ? {} : { yearKey: "chartYear", monthKey: "chartMonth" }
  )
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
      filters.year,
      filters.month,
    ],
    (id, y, m) =>
      isTeam
        ? api.organization.teams.dashboard.analytics.timeSeries([id, y, m])
        : api.organization.dashboard.analytics.timeSeries([id, y, m]),
    [orgId, filters.year, filters.month] as const,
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

  // --- AFFILIATE: ARC LINE / BAR CHART ---
  if (affiliate) {
    const isLoading =
      (isPreview && (previewLoading || previewSimulation === "loading")) ||
      (!isPreview && affiliateSearchPending)
    const isError =
      (isPreview && previewSimulation === "error") || affiliateSearchError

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

    return (
      <article
        className={`${styles.card} ${isPreview ? styles.cardWithPreview : ""}`}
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

        <div className={styles.chartBody}>
          {isLoading ? (
            <Skeleton lines={6} label="Loading performance chart" />
          ) : isError ? (
            <Alert tone="danger" title="Could not load chart data">
              {String(affiliateSearchError || "Please try again later.")}
            </Alert>
          ) : normalizedRows.length === 0 ? (
            <EmptyState
              title="No activity in this range"
              description="Share your tracking link or pick a wider date range."
            />
          ) : chartView === "line" ? (
            <LineChart
              label="Commission, clicks, and signups over time"
              data={lineData}
              series={[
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
              ]}
              height={240}
              formatValue={(value, s) =>
                s.key === "amount"
                  ? formatCurrency(value, currency)
                  : Math.round(value).toLocaleString("en-US")
              }
            />
          ) : (
            <BarChart
              label="Commission earned"
              period={periodLabel}
              data={barData}
              averageLabel="Average"
              valueLabel="Commission"
              categoryLabel="Date"
              height={240}
              formatValue={(value) => formatCurrency(value, currency)}
            />
          )}
        </div>

        {isPreview && (
          <div className={styles.previewBottomLeft}>
            <ChartCustomizationOptions triggerSize="w-5 h-5" dropdownSize="sm" />
          </div>
        )}
      </article>
    )
  }

  // --- ORGANIZATION / TEAM: preserved unchanged until next revamp step ---
  const searchError = organizationSearchError
  const searchPending = organizationSearchPending
  const baseColors: Record<string, string> = {
    visits: "#60A5FA",
    signups: "#34D399",
    sales: "#A78BFA",
    clickToSignupRate: "#5EEAD4",
    signupToPaidRate: "#F472B6",
    amount: "#F59E0B",
  }
  const symbol = formatCurrency(0, currency).replace(/[0.,\s]/g, "")
  const chartConfig: ChartConfig = {
    visits: { label: "Visits", color: "var(--chart-1)" },
    signups: { label: "Signups", color: "var(--chart-5)" },
    sales: { label: "Sales", color: "var(--chart-2)" },
    clickToSignupRate: { label: "Click to Signup (%)", color: "var(--chart-3)" },
    signupToPaidRate: { label: "Signup to Paid (%)", color: "var(--chart-6)" },
    amount: { label: `Revenue (${symbol})`, color: "var(--chart-4)" },
  }
  const chartKeys = Object.keys(chartConfig)

  return (
    <Card className="flex flex-col relative">
      <CardHeader className="flex flex-col items-start gap-2 space-y-0 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid flex-1 gap-1">
          <CardTitle className="text-lg">Daily Metrics</CardTitle>
          <CardDescription className="text-sm">
            Daily traffic, conversion trends, and revenue summary.
          </CardDescription>
        </div>
        <MonthSelect
          value={{ year: filters.year, month: filters.month }}
          onChange={(year, month) => setFilters({ year, month })}
          affiliate={false}
        />
      </CardHeader>
      <CardContent className="px-2 pt-4 sm:px-6 sm:pt-6">
        {searchPending ? (
          <div className="flex items-center justify-center h-[300px]">
            <Skeleton lines={5} />
          </div>
        ) : searchError ? (
          <Alert tone="danger" title="Failed to load chart data">
            {String(searchError)}
          </Alert>
        ) : (
          <ChartContainer config={chartConfig} className="h-[300px] w-full">
            <div className="h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={normalizedRows}>
                  <defs>
                    {chartKeys.map((key) => (
                      <linearGradient
                        id={`fill-${key}`}
                        key={key}
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor={baseColors[key]}
                          stopOpacity={0.5}
                        />
                        <stop
                          offset="100%"
                          stopColor={baseColors[key]}
                          stopOpacity={0.05}
                        />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid vertical={false} stroke="#E5E7EB" />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    minTickGap={32}
                  />
                  <ChartTooltip
                    cursor={false}
                    content={
                      <ChartTooltipContent affiliate={false} indicator="dot" />
                    }
                  />
                  {chartKeys.map((key) => (
                    <Area
                      key={key}
                      dataKey={key}
                      type="monotone"
                      fill={`url(#fill-${key})`}
                      stroke={baseColors[key]}
                      strokeWidth={2}
                    />
                  ))}
                  <ChartLegend
                    verticalAlign="bottom"
                    height={36}
                    content={
                      <ChartLegendContent
                        affiliate={false}
                        className="flex-wrap justify-center gap-x-4 gap-y-2"
                      />
                    }
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}
