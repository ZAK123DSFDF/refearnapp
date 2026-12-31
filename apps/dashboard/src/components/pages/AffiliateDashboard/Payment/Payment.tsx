"use client"

import React, { useEffect, useMemo, useState } from "react"
import { useAtomValue } from "jotai"
import { AffiliateYearDropdown } from "@/components/ui-custom/AffiliateYearDropdown"
import { DashboardThemeCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardThemeCustomizationOptions"
import { DashboardCardCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardCardCustomizationOptions"
import { TableCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/TableCustomizationOptions"
import { YearSelectCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/YearSelectCustomizationOptions"
import { usePaymentColumns } from "@/components/pages/AffiliateDashboard/Payment/PaymentColumns"
import { useQueryFilter } from "@/hooks/useQueryFilter"
import { useDashboardCard } from "@/hooks/useDashboardCard"
import { dummyAffiliatePayments } from "@/lib/types/organization/previewData"
import { dashboardThemeCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import { useAppQuery } from "@/hooks/useAppQuery"
import { TableView } from "@/components/ui-custom/TableView"
import { previewSimulationAtom } from "@/store/PreviewSimulationAtom"
import { api } from "@/lib/apiClient"
import { useAppTable } from "@/hooks/useAppTable"
import { useVerifyAffiliateSession } from "@/hooks/useVerifyAffiliateSession"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

interface AffiliateCommissionTableProps {
  orgId: string
  isPreview?: boolean
  affiliate: boolean
}

export default function AffiliateCommissionTable({
  orgId,
  isPreview,
  affiliate = false,
}: AffiliateCommissionTableProps) {
  const {
    dashboardHeaderDescColor,
    cardHeaderPrimaryTextColor,
    dashboardHeaderNameColor,
  } = useAtomValue(dashboardThemeCustomizationAtom)
  useVerifyAffiliateSession(orgId, affiliate, isPreview)
  const previewSimulation = useAtomValue(previewSimulationAtom)
  const dashboardCardStyle = useDashboardCard(affiliate)
  const { filters, setFilters } = useQueryFilter()
  const [isFakeLoadingPreview, setIsFakeLoadingPreview] = useState(false)

  useEffect(() => {
    if (!isPreview) return
    setIsFakeLoadingPreview(true)
    const timer = setTimeout(() => setIsFakeLoadingPreview(false), 800)
    return () => clearTimeout(timer)
  }, [filters, isPreview])

  const {
    data: yearSelectedData,
    error: searchError,
    isPending,
  } = useAppQuery(
    ["affiliate-commissions", orgId, filters.year],
    (id, year) => api.affiliate.dashboard.payment([id, year]),
    [orgId, filters.year] as const,
    { enabled: !!(orgId && !isPreview) }
  )

  const rows = useMemo(() => {
    if (!isPreview) return yearSelectedData ?? []
    if (previewSimulation === "empty") return []
    if (!filters.year) return dummyAffiliatePayments
    return dummyAffiliatePayments.filter(
      (row) => new Date(row.month).getFullYear() === filters.year
    )
  }, [filters.year, isPreview, previewSimulation, yearSelectedData])

  const currency = rows[0]?.currency || "USD"
  const fmtMoney = (amount: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(amount)

  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, row) => ({
          total: acc.total + Number(row.totalCommission ?? 0),
          paid: acc.paid + Number(row.paidCommission ?? 0),
          unpaid: acc.unpaid + Number(row.unpaidCommission ?? 0),
        }),
        { total: 0, paid: 0, unpaid: 0 }
      ),
    [rows]
  )

  const columns = usePaymentColumns(affiliate)
  const { table } = useAppTable({
    data: rows,
    columns,
  })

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
              Earnings and payouts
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
              Monthly breakdown of earned, paid, and unpaid commissions.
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
            <YearSelectCustomizationOptions triggerSize="w-6 h-6" />
          )}
          <AffiliateYearDropdown
            year={filters.year}
            onChange={(year) => setFilters({ year })}
            affiliate={affiliate}
          />
        </div>
      </header>

      <section className={styles.summaryStrip} aria-label="Yearly totals">
        <article className={styles.stripCard} style={dashboardCardStyle}>
          <span className={styles.stripLabel}>Total earned</span>
          <p className={styles.stripValue}>{fmtMoney(totals.total)}</p>
        </article>
        <article className={styles.stripCard} style={dashboardCardStyle}>
          <span className={styles.stripLabel}>Paid out</span>
          <p className={styles.stripValue}>{fmtMoney(totals.paid)}</p>
        </article>
        <article className={styles.stripCard} style={dashboardCardStyle}>
          <span className={styles.stripLabel}>Unpaid balance</span>
          <p className={styles.stripValue}>{fmtMoney(totals.unpaid)}</p>
        </article>
      </section>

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
              Monthly statements
            </h2>
            {isPreview && (
              <DashboardThemeCustomizationOptions
                name="cardHeaderPrimaryTextColor"
                buttonSize="w-4 h-4"
              />
            )}
          </div>
        </div>

        <div className={styles.tableScroll}>
          <TableView
            isPending={
              !!(
                (isPending && !isPreview) ||
                (isPreview &&
                  (isFakeLoadingPreview || previewSimulation === "loading"))
              )
            }
            error={
              isPreview && previewSimulation === "error"
                ? "Simulated error fetching commission data."
                : searchError
            }
            table={table}
            columns={columns}
            affiliate={affiliate}
            isPreview={isPreview}
            tableEmptyText="No commission data for the selected year."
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
              <TableCustomizationOptions triggerSize="w-6 h-6" type="payment" />
            </div>
          </>
        )}
      </section>
    </div>
  )
}
