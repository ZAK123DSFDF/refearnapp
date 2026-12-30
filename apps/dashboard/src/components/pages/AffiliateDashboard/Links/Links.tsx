"use client"

import React, { useEffect, useState } from "react"
import { useAtomValue } from "jotai"
import { useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/arc/button/button"
import { createAffiliateLink } from "@/app/affiliate/[orgId]/dashboard/links/action"
import { AffiliateLinkWithStats } from "@/lib/types/affiliate/affiliateLinkWithStats"
import { AffiliateDateRangeControl } from "@/components/ui-custom/AffiliateDateRangeControl"
import { DashboardThemeCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardThemeCustomizationOptions"
import { DashboardButtonCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardButtonCustomizationOptions"
import { DashboardCardCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardCardCustomizationOptions"
import { TableCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/TableCustomizationOptions"
import { useCustomToast } from "@/components/ui-custom/ShowCustomToast"
import { useAppQuery } from "@/hooks/useAppQuery"
import { useQueryFilter } from "@/hooks/useQueryFilter"
import { useLinksColumns } from "@/components/pages/AffiliateDashboard/Links/LinksColumns"
import { useDashboardCard } from "@/hooks/useDashboardCard"
import { dummyAffiliateLinksRaw } from "@/lib/types/organization/previewData"
import {
  dashboardButtonCustomizationAtom,
  dashboardThemeCustomizationAtom,
} from "@/store/DashboardCustomizationAtom"
import { useAppMutation } from "@/hooks/useAppMutation"
import { TableView } from "@/components/ui-custom/TableView"
import { previewSimulationAtom } from "@/store/PreviewSimulationAtom"
import { api } from "@/lib/apiClient"
import { useAppTable } from "@/hooks/useAppTable"
import { useVerifyAffiliateSession } from "@/hooks/useVerifyAffiliateSession"
import { SyncNotice } from "@/components/ui-custom/SyncNotice"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

interface AffiliateLinkProps {
  orgId: string
  isPreview?: boolean
  affiliate: boolean
}

export default function Links({
  orgId,
  isPreview,
  affiliate,
}: AffiliateLinkProps) {
  const {
    dashboardHeaderDescColor,
    dashboardHeaderNameColor,
    cardHeaderPrimaryTextColor,
  } = useAtomValue(dashboardThemeCustomizationAtom)
  useVerifyAffiliateSession(orgId, affiliate, isPreview)
  const previewSimulation = useAtomValue(previewSimulationAtom)
  const buttonCustom = useAtomValue(dashboardButtonCustomizationAtom)
  const dashboardCardStyle = useDashboardCard(affiliate)
  const { showCustomToast } = useCustomToast()
  const [isFakeLoading, setIsFakeLoading] = useState(false)
  const [isFakeLoadingPreview, setIsFakeLoadingPreview] = useState(false)
  const { filters } = useQueryFilter()
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!isPreview) return
    setIsFakeLoadingPreview(true)
    const timer = setTimeout(() => setIsFakeLoadingPreview(false), 800)
    return () => clearTimeout(timer)
  }, [filters, isPreview])

  const { data: orgData } = useAppQuery(
    ["organization-settings", orgId],
    (id) => api.organization.org([id]),
    [orgId] as const,
    { enabled: !!orgId }
  )
  const displayCurrency = orgData?.currency || "USD"

  const {
    data: searchData,
    error: searchError,
    isPending: searchPending,
  } = useAppQuery(
    ["affiliate-links", orgId, filters.startDate, filters.endDate],
    (id, y, m, s, e) => api.affiliate.dashboard.links([id, y, m, s, e]),
    [orgId, undefined, undefined, filters.startDate, filters.endDate] as const,
    { enabled: !!(orgId && !isPreview) }
  )

  const filteredPreviewData = React.useMemo(() => {
    if (!isPreview) return searchData as AffiliateLinkWithStats[]
    if (previewSimulation === "empty") return []
    if (!dummyAffiliateLinksRaw) return []

    return dummyAffiliateLinksRaw.map((link) => {
      const dateMatches = (dateStr: Date) => {
        const key = new Date(dateStr).toISOString().slice(0, 10)
        if (filters.startDate && key < filters.startDate) return false
        if (filters.endDate && key > filters.endDate) return false
        return true
      }

      const totalClicks = link.clicks
        .filter((c) => dateMatches(c.createdAt))
        .reduce((sum, c) => sum + c.count, 0)
      const totalSales = link.sales
        .filter((s) => dateMatches(s.createdAt))
        .reduce((sum, s) => sum + s.count, 0)
      const totalCommission = link.commissions
        .filter((com) => dateMatches(com.createdAt))
        .reduce((sum, com) => sum + com.amount, 0)
      const totalSignups = Math.ceil(totalSales * 1.5)

      return {
        id: link.id,
        fullUrl: link.fullUrl,
        createdAt: link.createdAt,
        clicks: totalClicks,
        signups: totalSignups,
        sales: totalSales,
        clickToSignupRate:
          totalClicks > 0
            ? parseFloat(((totalSignups / totalClicks) * 100).toFixed(2))
            : 0,
        signupToPaidRate:
          totalSignups > 0
            ? parseFloat(((totalSales / totalSignups) * 100).toFixed(2))
            : 0,
        commission: totalCommission,
      } satisfies AffiliateLinkWithStats
    })
  }, [isPreview, filters, previewSimulation, searchData])

  const mutation = useAppMutation(createAffiliateLink, {
    affiliate,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["affiliate-links", orgId],
      })
    },
  })

  const handleCreate = () => {
    if (isPreview) {
      setIsFakeLoading(true)
      setTimeout(() => {
        setIsFakeLoading(false)
        showCustomToast({
          type: "success",
          title: "Preview mode",
          description: "Simulated link creation.",
          affiliate,
        })
      }, 900)
    } else {
      mutation.mutate(orgId)
    }
  }

  const columns = useLinksColumns(affiliate, displayCurrency, orgId, isPreview)
  const { table } = useAppTable({
    data: isPreview ? (filteredPreviewData ?? []) : (searchData ?? []),
    columns,
  })

  const isCreating = mutation.isPending || isFakeLoading

  return (
    <div className={styles.pageStack}>
      <header className={styles.headerRow}>
        <div className={styles.headerCopy}>
          <div className={styles.titleRow}>
            <h1
              className={styles.pageTitle}
              style={{
                color: (affiliate && dashboardHeaderNameColor) || undefined,
              }}
            >
              Affiliate links
            </h1>
            {isPreview && (
              <DashboardThemeCustomizationOptions
                name="dashboardHeaderNameColor"
                buttonSize="w-4 h-4"
              />
            )}
          </div>
          <div className={styles.titleRow}>
            <p
              className={styles.pageSubtitle}
              style={{
                color: (affiliate && dashboardHeaderDescColor) || undefined,
              }}
            >
              {orgData
                ? `Earn ${
                    orgData.commissionType === "PERCENTAGE"
                      ? `${orgData.commissionValue}%`
                      : new Intl.NumberFormat("en-US", {
                          style: "currency",
                          currency: displayCurrency,
                        }).format(Number(orgData.commissionValue))
                  } commission on eligible sales${
                    orgData.commissionDurationValue
                      ? ` for ${orgData.commissionDurationValue} ${
                          orgData.commissionDurationValue === 1
                            ? orgData.commissionDurationUnit
                            : `${orgData.commissionDurationUnit}s`
                        } on subscriptions`
                      : ""
                  }.`
                : "Track your referral links and conversion performance."}
            </p>
            {isPreview && (
              <DashboardThemeCustomizationOptions
                name="dashboardHeaderDescColor"
                buttonSize="w-4 h-4"
              />
            )}
          </div>
        </div>

        <div className={styles.headerActions}>
          {isPreview && (
            <DashboardButtonCustomizationOptions triggerSize="w-6 h-6" />
          )}
          <Button
            onClick={handleCreate}
            loading={isCreating}
            style={{
              backgroundColor: isCreating
                ? (affiliate &&
                    buttonCustom.dashboardButtonDisabledBackgroundColor) ||
                  undefined
                : (affiliate && buttonCustom.dashboardButtonBackgroundColor) ||
                  undefined,
              borderColor: isCreating
                ? (affiliate &&
                    buttonCustom.dashboardButtonDisabledBackgroundColor) ||
                  undefined
                : (affiliate && buttonCustom.dashboardButtonBackgroundColor) ||
                  undefined,
              color: isCreating
                ? (affiliate &&
                    buttonCustom.dashboardButtonDisabledTextColor) ||
                  undefined
                : (affiliate && buttonCustom.dashboardButtonTextColor) ||
                  undefined,
            }}
          >
            Create link
          </Button>
        </div>
      </header>

      <section
        className={`${styles.card} ${isPreview ? styles.cardWithPreview : ""}`}
        style={dashboardCardStyle}
      >
        <div className={styles.cardHeader}>
          <div className={styles.inlineControl}>
            <h2
              className={styles.cardTitle}
              style={{
                color: (affiliate && cardHeaderPrimaryTextColor) || undefined,
              }}
            >
              Link stats
            </h2>
            {isPreview && (
              <DashboardThemeCustomizationOptions
                name="cardHeaderPrimaryTextColor"
                buttonSize="w-4 h-4"
              />
            )}
            <SyncNotice />
          </div>

          <AffiliateDateRangeControl
            affiliate={affiliate}
            isPreview={isPreview}
          />
        </div>

        <div className={styles.tableScroll}>
          <TableView
            isPending={
              !!(
                (searchPending && !isPreview) ||
                (isPreview &&
                  (isFakeLoadingPreview || previewSimulation === "loading"))
              )
            }
            error={
              isPreview && previewSimulation === "error"
                ? "Simulated error fetching affiliate links."
                : searchError
            }
            table={table}
            columns={columns}
            affiliate={affiliate}
            isPreview={isPreview}
            tableEmptyText="No affiliate links created yet."
          />
        </div>

        {isPreview && (
          <>
            <div className={styles.previewBottomLeft}>
              <DashboardCardCustomizationOptions
                triggerSize="w-6 h-6"
                dropdownSize="w-[150px]"
              />
            </div>
            <div className={styles.previewBottomRight}>
              <TableCustomizationOptions triggerSize="w-6 h-6" type="link" />
            </div>
          </>
        )}
      </section>
    </div>
  )
}
