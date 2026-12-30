"use client"

import React, { useEffect, useMemo, useState } from "react"
import { useAtomValue } from "jotai"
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
import affStyles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"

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

  const { filters } = useQueryFilter()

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
      filters.startDate,
      filters.endDate,
      dimension,
    ],
    (id, y, m, s, e, d) =>
      isTeam
        ? api.organization.teams.dashboard.analytics.referrers([
            id,
            y,
            m,
            s,
            e,
            d,
          ])
        : api.organization.dashboard.analytics.referrers([id, y, m, s, e, d]),
    [
      orgId,
      undefined,
      undefined,
      filters.startDate,
      filters.endDate,
      dimension,
    ] as const,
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

  const styles = affiliate ? affStyles : orgStyles

  const isLoading = affiliate
    ? (isPreview && (previewLoading || previewSimulation === "loading")) ||
      (!isPreview && affiliatePending)
    : (isPreview && (previewLoading || previewSimulation === "loading")) ||
      (!isPreview && organizationPending)

  const isError = affiliate
    ? (isPreview && previewSimulation === "error") || affiliateError
    : (isPreview && previewSimulation === "error") || organizationError

  const errorMessage = affiliate
    ? String(affiliateError || "Please try again later.")
    : String(organizationError || "Please try again later.")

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

      <div className={affStyles.donutWrap}>
        {isLoading ? (
          <Skeleton lines={5} label="Loading traffic breakdown" />
        ) : isError ? (
          <Alert tone="danger" title="Could not load traffic breakdown">
            {errorMessage}
          </Alert>
        ) : donutData.length === 0 ? (
          <EmptyState
            title="No traffic recorded"
            description={
              affiliate
                ? "Visitor sources appear once your links receive clicks."
                : "Traffic sources appear once your links receive clicks."
            }
          />
        ) : (
          <>
            {topItem && (
              <p className={affStyles.donutSummary}>
                Top{" "}
                {dimension === "referrer"
                  ? "source"
                  : dimension === "device"
                    ? "device"
                    : "browser"}
                :{" "}
                <span className={affStyles.donutSummaryStrong}>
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
        <div className={affStyles.previewBottomLeft}>
          <PieChartCustomizationOptions
            triggerSize="w-5 h-5"
            dropdownSize="sm"
          />
        </div>
      )}
    </article>
  )
}
