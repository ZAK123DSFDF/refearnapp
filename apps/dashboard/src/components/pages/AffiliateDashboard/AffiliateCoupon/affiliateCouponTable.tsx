"use client"

import React, { useState, useMemo, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { useAtomValue } from "jotai"
import { TableView } from "@/components/ui-custom/TableView"
import { TableTop } from "@/components/ui-custom/TableTop"
import { AppDialog } from "@/components/ui-custom/AppDialog"
import { affiliateCouponColumns } from "./affiliateCouponColumns"
import { AffiliateCouponDetails } from "@/components/ui-custom/AffiliateCouponDetails"
import { useAppTable } from "@/hooks/useAppTable"
import { useAppQuery } from "@/hooks/useAppQuery"
import { useQueryFilter } from "@/hooks/useQueryFilter"
import { api } from "@/lib/apiClient"
import PaginationControls from "@/components/ui-custom/PaginationControls"
import { AffiliateCouponData } from "@/lib/types/affiliate/affiliateCouponData"
import { useCustomToast } from "@/components/ui-custom/ShowCustomToast"
import { useAppMutation } from "@/hooks/useAppMutation"
import { markCouponAsSeenAction } from "@/app/affiliate/[orgId]/dashboard/coupons/action"
import { getDummyCoupons } from "@/lib/types/analytics/dummyCouponData"
import { dashboardThemeCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import { useDashboardCard } from "@/hooks/useDashboardCard"
import { DashboardThemeCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardThemeCustomizationOptions"
import { DashboardCardCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardCardCustomizationOptions"
import { TableCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/TableCustomizationOptions"
import { previewSimulationAtom } from "@/store/PreviewSimulationAtom"
import { showNotificationAtom } from "@/store/ShowNotificationAtom"
import { useVerifyAffiliateSession } from "@/hooks/useVerifyAffiliateSession"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

export default function AffiliateCouponsTable({
  orgId,
  isPreview = false,
  affiliate = true,
}: {
  orgId: string
  isPreview?: boolean
  affiliate: boolean
}) {
  const {
    dashboardHeaderDescColor,
    dashboardHeaderNameColor,
    cardHeaderPrimaryTextColor,
  } = useAtomValue(dashboardThemeCustomizationAtom)
  useVerifyAffiliateSession(orgId, affiliate, isPreview)
  const previewSimulation = useAtomValue(previewSimulationAtom)
  const dashboardCardStyle = useDashboardCard(true)
  const showNotificationSwitch = useAtomValue(showNotificationAtom)
  const [selectedCoupon, setSelectedCoupon] =
    useState<AffiliateCouponData | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const { showCustomToast } = useCustomToast()
  const { filters, setFilters } = useQueryFilter({ emailKey: "code" })
  const router = useRouter()
  const queryClient = useQueryClient()

  const [isFakeLoadingPreview, setIsFakeLoadingPreview] = useState(false)
  useEffect(() => {
    if (!isPreview) return
    setIsFakeLoadingPreview(true)
    const timer = setTimeout(() => setIsFakeLoadingPreview(false), 600)
    return () => clearTimeout(timer)
  }, [filters.offset, filters.email, isPreview])

  const {
    data: serverData,
    isPending,
    error,
  } = useAppQuery(
    ["affiliate-coupons", orgId, filters.offset, filters.email],
    (id, query) => api.affiliate.dashboard.coupons([id, query]),
    [orgId, { offset: filters.offset, code: filters.email }] as const,
    { enabled: !!orgId && !isPreview }
  )

  const processedData = useMemo(() => {
    if (!isPreview) return serverData
    if (previewSimulation === "empty") return { rows: [], hasNext: false }
    const allDummy = getDummyCoupons()
    const PAGE_SIZE = 10
    const searchFilter = filters.email?.toLowerCase() ?? ""
    const filtered = allDummy.filter(
      (c) => !searchFilter || c.code.toLowerCase().includes(searchFilter)
    )
    const start = ((filters.offset ?? 1) - 1) * PAGE_SIZE
    const end = start + PAGE_SIZE
    return {
      rows: filtered.slice(start, end),
      hasNext: filtered.length > end,
    }
  }, [isPreview, serverData, filters.email, filters.offset, previewSimulation])

  const { mutate: markAsSeen } = useAppMutation(
    ({ couponId }: { couponId: string }) =>
      markCouponAsSeenAction({ orgId, couponId }),
    {
      affiliate: true,
      disableSuccessToast: true,
      onSuccess: (res) => {
        if (res.ok && !isPreview) {
          router.refresh()
          queryClient.invalidateQueries({
            queryKey: ["affiliate-coupons", orgId],
          })
        }
      },
    }
  )

  const handleDetailsClick = useCallback(
    (coupon: AffiliateCouponData) => {
      setSelectedCoupon(coupon)
      setIsDialogOpen(true)
      if (!coupon.isSeenByAffiliate && !isPreview) {
        markAsSeen({ couponId: coupon.id })
      }
    },
    [isPreview, markAsSeen]
  )

  const effectiveShowNotification = isPreview ? showNotificationSwitch : true
  const columns = useMemo(
    () =>
      affiliateCouponColumns(
        handleDetailsClick,
        showCustomToast,
        effectiveShowNotification
      ),
    [handleDetailsClick, showCustomToast, effectiveShowNotification]
  )

  const rows = processedData?.rows ?? []
  const hasNext = processedData?.hasNext ?? false
  const { table } = useAppTable({
    data: rows,
    columns,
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
              Coupons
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
              style={{ color: dashboardHeaderDescColor || undefined }}
            >
              Share these discount codes with your audience to earn commissions.
            </p>
            {isPreview && (
              <DashboardThemeCustomizationOptions
                name="dashboardHeaderDescColor"
                buttonSize="w-4 h-4"
              />
            )}
          </div>
        </div>
      </header>

      <section
        className={`${styles.card} ${isPreview ? styles.cardWithPreview : ""}`}
        style={dashboardCardStyle}
      >
        <div className={styles.inlineControl}>
          <h2
            className={styles.cardTitle}
            style={{ color: cardHeaderPrimaryTextColor || undefined }}
          >
            Available coupons
          </h2>
          {isPreview && (
            <DashboardThemeCustomizationOptions
              name="cardHeaderPrimaryTextColor"
              buttonSize="w-4 h-4"
            />
          )}
        </div>

        <TableTop
          filters={{ email: filters.email ?? undefined }}
          onEmailChange={(val) =>
            setFilters({ email: val || undefined, offset: 1 })
          }
          onOrderChange={() => {}}
          affiliate={true}
          table={table}
          hideOrder={true}
          placeholder="Search by code"
        />

        <div className={styles.tableScroll}>
          <TableView
            isPending={
              (isPending && !isPreview) ||
              (isPreview &&
                (isFakeLoadingPreview || previewSimulation === "loading"))
            }
            error={
              isPreview && previewSimulation === "error"
                ? "Simulated error fetching coupons."
                : error || undefined
            }
            table={table}
            columns={columns}
            affiliate={true}
            isPreview={isPreview}
            tableEmptyText="No coupons assigned to you yet."
          />
        </div>

        <PaginationControls
          offset={filters.offset ?? 1}
          tableDataLength={rows.length}
          hasNext={hasNext}
          setFilters={setFilters}
        />

        {isPreview && (
          <>
            <div className={styles.previewBottomLeft}>
              <DashboardCardCustomizationOptions
                triggerSize="w-6 h-6"
                dropdownSize="w-[150px]"
              />
            </div>
            <div className={styles.previewBottomRight}>
              <TableCustomizationOptions triggerSize="w-6 h-6" />
            </div>
          </>
        )}
      </section>

      <AppDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title="Coupon details"
        description="Review reward terms and sharing details."
        affiliate={true}
        showFooter={false}
        maxWidth={480}
      >
        {selectedCoupon && <AffiliateCouponDetails coupon={selectedCoupon} />}
      </AppDialog>
    </div>
  )
}
