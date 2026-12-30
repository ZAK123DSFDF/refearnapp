"use client"

import React, { useMemo, useState, useEffect } from "react"
import { useAtomValue } from "jotai"
import { TableView } from "@/components/ui-custom/TableView"
import { useQueryFilter } from "@/hooks/useQueryFilter"
import { useAppQuery } from "@/hooks/useAppQuery"
import { api } from "@/lib/apiClient"
import PaginationControls from "@/components/ui-custom/PaginationControls"
import { useAppTable } from "@/hooks/useAppTable"
import { AffiliateReferralColumns } from "./AffiliateReferralColumns"
import { previewSimulationAtom } from "@/store/PreviewSimulationAtom"
import { dashboardThemeCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import { useDashboardCard } from "@/hooks/useDashboardCard"
import { getDummyReferrals } from "@/lib/types/analytics/dummyReferralData"
import { DashboardThemeCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardThemeCustomizationOptions"
import { useVerifyAffiliateSession } from "@/hooks/useVerifyAffiliateSession"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

export default function AffiliateReferralsTable({
  orgId,
  isPreview = false,
  affiliate = true,
}: {
  orgId: string
  isPreview?: boolean
  affiliate: boolean
}) {
  const {
    cardHeaderPrimaryTextColor,
    dashboardHeaderNameColor,
    dashboardHeaderDescColor,
  } = useAtomValue(dashboardThemeCustomizationAtom)
  const previewSimulation = useAtomValue(previewSimulationAtom)
  const dashboardCardStyle = useDashboardCard(true)
  useVerifyAffiliateSession(orgId, affiliate, isPreview)
  const { filters, setFilters } = useQueryFilter({})

  const [isFakeLoadingPreview, setIsFakeLoadingPreview] = useState(false)
  useEffect(() => {
    if (!isPreview) return
    setIsFakeLoadingPreview(true)
    const timer = setTimeout(() => setIsFakeLoadingPreview(false), 500)
    return () => clearTimeout(timer)
  }, [filters.offset, isPreview])

  const {
    data: serverData,
    isPending,
    error,
  } = useAppQuery(
    ["affiliate-referrals", orgId, filters.offset],
    (id, query) => api.affiliate.dashboard.referrals([id, query]),
    [orgId, { offset: filters.offset }] as const,
    { enabled: !!orgId && !isPreview }
  )

  const processedData = useMemo(() => {
    if (!isPreview) return serverData
    if (previewSimulation === "empty") return { rows: [], hasNext: false }
    const allDummy = getDummyReferrals()
    const PAGE_SIZE = 10
    const start = ((filters.offset ?? 1) - 1) * PAGE_SIZE
    const end = start + PAGE_SIZE
    return {
      rows: allDummy.slice(start, end),
      hasNext: allDummy.length > end,
    }
  }, [isPreview, serverData, filters.offset, previewSimulation])

  const rows = processedData?.rows ?? []
  const hasNext = processedData?.hasNext ?? false
  const { table } = useAppTable({
    data: rows,
    columns: AffiliateReferralColumns,
    manualPagination: true,
  })

  return (
    <div className={styles.pageStack}>
      <header className={styles.headerRow}>
        <div className={styles.headerCopy}>
          <div className={styles.titleRow}>
            <h1
              className={styles.pageTitle}
              style={{ color: dashboardHeaderNameColor || undefined }}
            >
              Referrals
            </h1>
            {isPreview && (
              <DashboardThemeCustomizationOptions
                name="dashboardHeaderNameColor"
                buttonSize="w-4 h-4"
              />
            )}
          </div>
          <p
            className={styles.pageSubtitle}
            style={{ color: dashboardHeaderDescColor || undefined }}
          >
            Track signups and commissions attributed to your links.
          </p>
        </div>
      </header>

      <section className={styles.card} style={dashboardCardStyle}>
        <div className={styles.inlineControl}>
          <h2
            className={styles.cardTitle}
            style={{ color: cardHeaderPrimaryTextColor || undefined }}
          >
            My referrals
          </h2>
          {isPreview && (
            <DashboardThemeCustomizationOptions
              name="cardHeaderPrimaryTextColor"
              buttonSize="w-4 h-4"
            />
          )}
        </div>

        <div className={styles.tableScroll}>
          <TableView
            isPending={
              (isPending && !isPreview) ||
              (isPreview &&
                (isFakeLoadingPreview || previewSimulation === "loading"))
            }
            error={
              isPreview && previewSimulation === "error"
                ? "Simulated error fetching referrals."
                : error || undefined
            }
            table={table}
            affiliate={true}
            columns={AffiliateReferralColumns}
            isPreview={isPreview}
            tableEmptyText="No referred users yet."
          />
        </div>

        <PaginationControls
          offset={filters.offset ?? 1}
          tableDataLength={rows.length}
          hasNext={hasNext}
          setFilters={setFilters}
        />
      </section>
    </div>
  )
}
