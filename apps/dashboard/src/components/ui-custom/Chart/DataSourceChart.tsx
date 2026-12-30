"use client"

import React, { useEffect, useMemo, useState } from "react"
import { Label, Pie, PieChart } from "recharts"
import { useAtomValue } from "jotai"
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartConfig,
} from "@/components/ui/chart"
import MonthSelect from "@/components/ui-custom/MonthSelect"
import { Alert } from "@/components/arc/alert/alert"
import {
  DonutChart,
  type DonutChartDatum,
} from "@/components/arc/donut-chart/donut-chart"
import { EmptyState } from "@/components/arc/empty-state/empty-state"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { DashboardThemeCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardThemeCustomizationOptions"
import { PieChartCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/PieChartCustomizationOptions"
import {
  AffiliateReferrerStat,
  OrganizationReferrerStat,
} from "@/lib/types/affiliate/affiliateReferrerStat"
import { useQueryFilter } from "@/hooks/useQueryFilter"
import { useDashboardCard } from "@/hooks/useDashboardCard"
import { dummySourceData } from "@/lib/types/analytics/dummySourceData"
import {
  dashboardThemeCustomizationAtom,
  pieChartColorCustomizationAtom,
} from "@/store/DashboardCustomizationAtom"
import { useAppQuery } from "@/hooks/useAppQuery"
import { previewSimulationAtom } from "@/store/PreviewSimulationAtom"
import { useVerifyTeamSession } from "@/hooks/useVerifyTeamSession"
import { useVerifyAffiliateSession } from "@/hooks/useVerifyAffiliateSession"
import { api } from "@/lib/apiClient"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

const chartConfig: ChartConfig = {
  visitors: { label: "Visitors" },
}

type Dimension = "referrer" | "device" | "browser"

const dimensionOptions = [
  { value: "referrer", label: "Sources" },
  { value: "device", label: "Devices" },
  { value: "browser", label: "Browsers" },
]

export default function SocialTrafficPieChart({
  orgId,
  isPreview = false,
  affiliate = false,
  isTeam = false,
}: {
  orgId: string
  isPreview?: boolean
  affiliate: boolean
  isTeam?: boolean
}) {
  const [dimension, setDimension] = useState<Dimension>("referrer")
  const { cardHeaderDescriptionTextColor, cardHeaderPrimaryTextColor } =
    useAtomValue(dashboardThemeCustomizationAtom)
  const dashboardCardStyle = useDashboardCard(affiliate)
  useVerifyTeamSession(orgId, isTeam)
  useVerifyAffiliateSession(orgId, affiliate, isPreview)
  const pieCustom = useAtomValue(pieChartColorCustomizationAtom)
  const previewSimulation = useAtomValue(previewSimulationAtom)

  const { filters, setFilters } = useQueryFilter(
    affiliate ? {} : { yearKey: "sourceYear", monthKey: "sourceMonth" }
  )

  const {
    data: affiliateData,
    error: affiliateError,
    isPending: affiliatePending,
  } = useAppQuery(
    [
      "affiliate-source",
      orgId,
      filters.startDate,
      filters.endDate,
      dimension,
    ],
    (id, y, m, s, e, d) =>
      api.affiliate.dashboard.analytics.referrers([id, y, m, s, e, d]),
    [
      orgId,
      undefined,
      undefined,
      filters.startDate,
      filters.endDate,
      dimension,
    ] as const,
    { enabled: !!(affiliate && orgId && !isPreview) }
  )

  const {
    data: organizationData,
    error: organizationError,
    isPending: organizationPending,
  } = useAppQuery(
    [
      isTeam ? "team-source" : "organization-source",
      orgId,
      filters.year,
      filters.month,
    ],
    (id, y, m) =>
      isTeam
        ? api.organization.teams.dashboard.analytics.referrers([id, y, m])
        : api.organization.dashboard.analytics.referrers([id, y, m]),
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

  const effectiveData = useMemo(() => {
    if (isPreview) {
      if (previewSimulation === "empty") return []
      return dummySourceData
    }
    if (affiliate && affiliateData)
      return affiliateData as AffiliateReferrerStat[]
    if (!affiliate && organizationData) {
      return organizationData as OrganizationReferrerStat[]
    }
    return []
  }, [
    affiliate,
    affiliateData,
    isPreview,
    organizationData,
    previewSimulation,
  ])

  // --- AFFILIATE: ARC DONUT CHART WITH BREAKDOWN SWITCH ---
  if (affiliate) {
    const isLoading =
      (isPreview && (previewLoading || previewSimulation === "loading")) ||
      (!isPreview && affiliatePending)
    const isError =
      (isPreview && previewSimulation === "error") || affiliateError

    const customColors = [
      pieCustom.pieColor1,
      pieCustom.pieColor2,
      pieCustom.pieColor3,
      pieCustom.pieColor4,
      pieCustom.pieColor5,
      pieCustom.pieColor6,
      pieCustom.pieColor7,
      pieCustom.pieColor8,
    ]

    const donutData: DonutChartDatum[] = effectiveData
      .filter((stat) => Number(stat.clicks) > 0)
      .map((stat, index) => ({
        key: stat.referrer || "Direct",
        label: stat.referrer || "Direct",
        value: Number(stat.clicks),
        color: customColors[index] || undefined,
      }))

    const total = donutData.reduce((sum, item) => sum + item.value, 0)
    const topItem =
      donutData.length > 0
        ? [...donutData].sort((a, b) => b.value - a.value)[0]
        : null
    const topShare =
      topItem && total > 0 ? Math.round((topItem.value / total) * 100) : 0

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
                Traffic breakdown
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
              {dimension === "referrer"
                ? "Visits by referrer"
                : dimension === "device"
                  ? "Visits by device type"
                  : "Visits by browser"}
            </p>
          </div>

          <SegmentedControl
            label="Traffic dimension"
            options={dimensionOptions}
            value={dimension}
            onValueChange={(next) => setDimension(next as Dimension)}
          />
        </header>

        <div className={styles.donutWrap}>
          {isLoading ? (
            <Skeleton lines={5} label="Loading traffic breakdown" />
          ) : isError ? (
            <Alert tone="danger" title="Could not load traffic breakdown">
              {String(affiliateError || "Please try again later.")}
            </Alert>
          ) : donutData.length === 0 ? (
            <EmptyState
              title="No traffic recorded"
              description="Visitor sources appear once your links receive clicks."
            />
          ) : (
            <>
              {topItem && (
                <p className={styles.donutSummary}>
                  Top{" "}
                  {dimension === "referrer"
                    ? "source"
                    : dimension === "device"
                      ? "device"
                      : "browser"}
                  :{" "}
                  <span className={styles.donutSummaryStrong}>
                    {topItem.label}
                  </span>{" "}
                  ({topShare}% of {total.toLocaleString("en-US")} clicks)
                </p>
              )}
              <DonutChart
                data={donutData}
                label="Traffic breakdown"
                unit="clicks"
                totalLabel="Clicks"
                size={196}
                thickness={22}
                maxSegments={6}
                groupBelow={0.04}
                otherLabel="Other"
                legend
              />
            </>
          )}
        </div>

        {isPreview && (
          <div className={styles.previewBottomLeft}>
            <PieChartCustomizationOptions
              triggerSize="w-5 h-5"
              dropdownSize="sm"
            />
          </div>
        )}
      </article>
    )
  }

  // --- ORGANIZATION / TEAM: preserved unchanged until next revamp step ---
  const chartData = effectiveData.map((stat, index) => {
    const palette = [
      "#ef4444",
      "#f97316",
      "#8b5cf6",
      "#10b981",
      "#facc15",
      "#ec4899",
      "#3b82f6",
      "#0ea5e9",
    ]
    return {
      platform: stat.referrer,
      visitors: stat.clicks,
      fill: palette[index % palette.length],
    }
  })
  const totalVisitors = chartData.reduce((acc, curr) => acc + curr.visitors, 0)

  return (
    <Card className="flex flex-col relative">
      <CardHeader className="flex items-center gap-2 space-y-0 py-5 sm:flex-row">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 w-full">
          <div className="grid gap-1">
            <CardTitle className="text-lg">Social Traffic</CardTitle>
            <CardDescription className="text-sm">Visitor Source</CardDescription>
          </div>
          <MonthSelect
            value={{ year: filters.year, month: filters.month }}
            onChange={(year, month) => setFilters({ year, month })}
            affiliate={false}
          />
        </div>
      </CardHeader>
      <CardContent className="flex-1 flex justify-center items-center">
        {organizationPending ? (
          <Skeleton lines={5} />
        ) : organizationError ? (
          <Alert tone="danger" title="Failed to load sources">
            {String(organizationError)}
          </Alert>
        ) : chartData.length === 0 ? (
          <EmptyState
            title="No sources found"
            description="Traffic sources appear after clicks arrive."
          />
        ) : (
          <ChartContainer
            config={chartConfig}
            className="aspect-square max-w-[320px] w-full"
          >
            <PieChart>
              <ChartTooltip
                cursor={false}
                content={<ChartTooltipContent affiliate={false} hideLabel />}
              />
              <Pie
                data={chartData}
                dataKey="visitors"
                nameKey="platform"
                innerRadius={100}
                outerRadius={140}
                paddingAngle={3}
              >
                <Label
                  content={({ viewBox }) => {
                    if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                      return (
                        <text
                          x={viewBox.cx}
                          y={viewBox.cy}
                          textAnchor="middle"
                          dominantBaseline="middle"
                        >
                          <tspan
                            x={viewBox.cx}
                            y={viewBox.cy}
                            className="fill-blue-600 dark:fill-blue-400 text-3xl font-extrabold"
                          >
                            {totalVisitors.toLocaleString()}
                          </tspan>
                          <tspan
                            x={viewBox.cx}
                            y={(viewBox.cy || 0) + 20}
                            className="fill-gray-500 dark:fill-gray-400 text-base font-medium"
                          >
                            Visitors
                          </tspan>
                        </text>
                      )
                    }
                  }}
                />
              </Pie>
            </PieChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}
