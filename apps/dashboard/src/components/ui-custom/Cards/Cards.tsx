"use client"

import React, { useEffect, useState } from "react"
import { useAtomValue } from "jotai"
import { Alert } from "@/components/arc/alert/alert"
import { Badge } from "@/components/arc/badge/badge"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import {
  getDummyAffiliateStats,
} from "@/lib/types/analytics/dummyKpiData"
import { DashboardThemeCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardThemeCustomizationOptions"
import { DashboardCardCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardCardCustomizationOptions"
import { KpiCardCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/KpiCardCustomizationOptions"
import {
  AffiliateKpiStats,
  OrganizationKpiStats,
} from "@/lib/types/affiliate/affiliateKpiStats"
import { useQueryFilter } from "@/hooks/useQueryFilter"
import { useDashboardCard } from "@/hooks/useDashboardCard"
import {
  dashboardThemeCustomizationAtom,
  kpiCardCustomizationAtom,
} from "@/store/DashboardCustomizationAtom"
import { useAppQuery } from "@/hooks/useAppQuery"
import { previewSimulationAtom } from "@/store/PreviewSimulationAtom"
import { useVerifyTeamSession } from "@/hooks/useVerifyTeamSession"
import { useVerifyAffiliateSession } from "@/hooks/useVerifyAffiliateSession"
import { api } from "@/lib/apiClient"
import affStyles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"

interface ExtendedAffiliateKpiStats extends AffiliateKpiStats {
  availableUnpaid?: number
  heldUnpaid?: number
  comparison?: {
    commissionChange?: string
    visitorsChange?: string
    signupsChange?: string
    salesChange?: string
    previousCommission?: number
    previousVisitors?: number
    startDate?: string
    endDate?: string
    days?: number
  }
}

interface ExtendedOrganizationKpiStats extends OrganizationKpiStats {
  pendingAffiliates?: number
  totalLeads?: number
  availableUnpaid?: number
  heldUnpaid?: number
  flaggedInvoicesCount?: number
  comparison?: {
    revenueChange?: string
    commissionChange?: string
    visitorsChange?: string
    signupsChange?: string
    salesChange?: string
    startDate?: string
    endDate?: string
    days?: number
  }
}

interface CardsProps {
  orgId: string
  affiliate: boolean
  isPreview?: boolean
  isTeam?: boolean
}

function deltaTone(change?: string): "success" | "danger" | "neutral" | "info" {
  if (!change) return "neutral"
  if (change === "New") return "info"
  if (change.startsWith("+")) return "success"
  if (change.startsWith("-")) return "danger"
  return "neutral"
}

function splitCurrency(amount: number, currency: string) {
  const formatted = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
  const dot = formatted.lastIndexOf(".")
  if (dot === -1) return { whole: formatted, cents: "" }
  return { whole: formatted.slice(0, dot), cents: formatted.slice(dot) }
}

const Cards = ({
  orgId,
  affiliate = false,
  isPreview = false,
  isTeam = false,
}: CardsProps) => {
  const { cardHeaderPrimaryTextColor } = useAtomValue(
    dashboardThemeCustomizationAtom
  )
  useVerifyTeamSession(orgId, isTeam)
  useVerifyAffiliateSession(orgId, affiliate, isPreview)
  const previewSimulation = useAtomValue(previewSimulationAtom)
  const dashboardCardStyle = useDashboardCard(affiliate)
  const kpiCard = useAtomValue(kpiCardCustomizationAtom)

  const { filters } = useQueryFilter()

  const {
    data: affiliateSearchData,
    error: affiliateError,
    isPending: affiliateSearchPending,
  } = useAppQuery(
    ["affiliate-card", orgId, filters.startDate, filters.endDate],
    (id, y, m, s, e) => api.affiliate.dashboard.analytics.kpi([id, y, m, s, e]),
    [orgId, undefined, undefined, filters.startDate, filters.endDate] as const,
    { enabled: !!(affiliate && orgId && !isPreview) }
  )

  const {
    data: organizationSearchData,
    error: organizationError,
    isPending: organizationSearchPending,
  } = useAppQuery(
    [
      isTeam ? "team-card" : "organization-card",
      orgId,
      filters.startDate,
      filters.endDate,
    ],
    (id, y, m, s, e) =>
      isTeam
        ? api.organization.teams.dashboard.analytics.kpi([id, y, m, s, e])
        : api.organization.dashboard.analytics.kpi([id, y, m, s, e]),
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

  const { data: currency = "USD" } = useAppQuery(
    ["org-currency", orgId],
    (id) => api.organization.currency([id]),
    [orgId] as const,
    { enabled: !!orgId }
  )

  const displayCurrency = React.useMemo(() => {
    const dataCurrency = affiliate
      ? (affiliateSearchData?.[0] as AffiliateKpiStats)?.currency
      : (organizationSearchData?.[0] as OrganizationKpiStats)?.currency
    return dataCurrency || currency
  }, [affiliate, affiliateSearchData, organizationSearchData, currency])

  const cardCustomStyle = {
    ...dashboardCardStyle,
    ...(kpiCard.cardBackgroundColor
      ? { backgroundColor: kpiCard.cardBackgroundColor }
      : {}),
  }

  // --- AFFILIATE: MERCURY BALANCE SPLIT ---
  if (affiliate) {
    const styles = affStyles
    const isLoading =
      (isPreview && (previewLoading || previewSimulation === "loading")) ||
      (!isPreview && affiliateSearchPending)
    const isError = (isPreview && previewSimulation === "error") || affiliateError

    const stats: ExtendedAffiliateKpiStats | null = isPreview
      ? previewSimulation === "empty"
        ? null
        : {
            ...getDummyAffiliateStats(displayCurrency),
            availableUnpaid: getDummyAffiliateStats(displayCurrency)
              .totalCommissionUnpaid,
            heldUnpaid: 120,
            comparison: {
              commissionChange: "+18%",
              visitorsChange: "+12%",
              signupsChange: "+8%",
              salesChange: "+24%",
              days: 30,
            },
          }
      : ((affiliateSearchData?.[0] as ExtendedAffiliateKpiStats | undefined) ??
        null)

    const fmtMoney = (amount: number) =>
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: displayCurrency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount)

    const totalCommission = stats?.totalCommission ?? 0
    const { whole, cents } = splitCurrency(totalCommission, displayCurrency)
    const availableUnpaid =
      stats?.availableUnpaid ?? stats?.totalCommissionUnpaid ?? 0
    const heldUnpaid = stats?.heldUnpaid ?? 0
    const paidAmount = stats?.totalCommissionPaid ?? 0
    const totalVisitors = stats?.totalVisitors ?? 0
    const totalSignups = stats?.totalSignups ?? 0
    const totalSales = stats?.totalSales ?? 0
    const clickToSignupRate = stats?.clickToSignupRate ?? 0
    const signupToPaidRate = stats?.signupToPaidRate ?? 0

    if (isLoading) {
      return (
        <div className={styles.pageStack} aria-busy="true">
          <div className={styles.mercuryGrid}>
            <div className={styles.card}>
              <Skeleton lines={3} label="Loading earnings summary" />
            </div>
            <div className={styles.card}>
              <Skeleton lines={5} label="Loading program summary" />
            </div>
          </div>
          <div className={styles.stripGrid}>
            {[0, 1, 2].map((idx) => (
              <div key={idx} className={styles.stripCard}>
                <Skeleton lines={2} label="Loading metric" />
              </div>
            ))}
          </div>
        </div>
      )
    }

    if (isError) {
      return (
        <Alert tone="danger" title="Could not load earnings summary">
          {String(affiliateError || "Please try again in a moment.")}
        </Alert>
      )
    }

    return (
      <div className={styles.pageStack}>
        <section className={styles.mercuryGrid} aria-label="Earnings summary">
          <article
            className={`${styles.card} ${isPreview ? styles.cardWithPreview : ""}`}
            style={cardCustomStyle}
          >
            <div className={styles.heroTop}>
              <span
                className={styles.stripLabel}
                style={{
                  color:
                    kpiCard.cardSecondaryTextColor ||
                    cardHeaderPrimaryTextColor ||
                    undefined,
                }}
              >
                Commission earned
              </span>
              {stats?.comparison?.commissionChange && (
                <Badge
                  tone={deltaTone(stats.comparison.commissionChange)}
                  size="sm"
                >
                  {stats.comparison.commissionChange} vs previous period
                </Badge>
              )}
            </div>

            <div className={styles.heroAmountRow}>
              <span
                className={styles.heroAmount}
                style={{
                  color: kpiCard.cardPrimaryTextColor || undefined,
                }}
              >
                {whole}
                <span className={styles.heroCents}>{cents}</span>
              </span>
            </div>

            <p className={styles.cardMeta}>
              {stats?.comparison?.days
                ? `Last ${stats.comparison.days} days (${displayCurrency})`
                : `Selected reporting range (${displayCurrency})`}
            </p>

            {isPreview && (
              <>
                <div className={styles.previewBottomLeft}>
                  <DashboardCardCustomizationOptions
                    triggerSize="w-6 h-6"
                    dropdownSize="w-[150px]"
                  />
                </div>
                <div className={styles.previewBottomRight}>
                  <KpiCardCustomizationOptions
                    triggerSize="w-6 h-6"
                    dropdownSize="w-[180px]"
                  />
                </div>
              </>
            )}
          </article>

          <article className={styles.card} style={cardCustomStyle}>
            <div className={styles.cardHeader}>
              <h2
                className={styles.cardTitle}
                style={{ color: cardHeaderPrimaryTextColor || undefined }}
              >
                Payout breakdown
              </h2>
              {isPreview && (
                <DashboardThemeCustomizationOptions
                  name="cardHeaderPrimaryTextColor"
                  buttonSize="w-4 h-4"
                />
              )}
            </div>

            <dl className={styles.summaryList}>
              <div className={styles.summaryRow}>
                <dt>Available to withdraw</dt>
                <dd>{fmtMoney(availableUnpaid)}</dd>
              </div>
              <div className={styles.summaryRow}>
                <dt>On hold</dt>
                <dd>{fmtMoney(heldUnpaid)}</dd>
              </div>
              <div className={styles.summaryRow}>
                <dt>Paid in period</dt>
                <dd>{fmtMoney(paidAmount)}</dd>
              </div>
              <div className={styles.summaryRow}>
                <dt>Sales credited</dt>
                <dd>{totalSales.toLocaleString("en-US")}</dd>
              </div>
            </dl>
          </article>
        </section>

        <section className={styles.stripGrid} aria-label="Traffic metrics">
          <article className={styles.stripCard} style={cardCustomStyle}>
            <div className={styles.stripTop}>
              <span className={styles.stripLabel}>Clicks</span>
              {stats?.comparison?.visitorsChange && (
                <Badge
                  tone={deltaTone(stats.comparison.visitorsChange)}
                  size="sm"
                >
                  {stats.comparison.visitorsChange}
                </Badge>
              )}
            </div>
            <p className={styles.stripValue}>
              {totalVisitors.toLocaleString("en-US")}
            </p>
            <p className={styles.cardMeta}>
              {stats?.totalLinks ?? 0} active tracking links
            </p>
          </article>

          <article className={styles.stripCard} style={cardCustomStyle}>
            <div className={styles.stripTop}>
              <span className={styles.stripLabel}>Signups</span>
              {stats?.comparison?.signupsChange && (
                <Badge
                  tone={deltaTone(stats.comparison.signupsChange)}
                  size="sm"
                >
                  {stats.comparison.signupsChange}
                </Badge>
              )}
            </div>
            <p className={styles.stripValue}>
              {totalSignups.toLocaleString("en-US")}
            </p>
            <p className={styles.cardMeta}>
              {clickToSignupRate}% click to signup rate
            </p>
          </article>

          <article className={styles.stripCard} style={cardCustomStyle}>
            <div className={styles.stripTop}>
              <span className={styles.stripLabel}>Paid conversions</span>
              {stats?.comparison?.salesChange && (
                <Badge
                  tone={deltaTone(stats.comparison.salesChange)}
                  size="sm"
                >
                  {stats.comparison.salesChange}
                </Badge>
              )}
            </div>
            <p className={styles.stripValue}>
              {(stats?.totalPaidReferrals ?? 0).toLocaleString("en-US")}
            </p>
            <p className={styles.cardMeta}>
              {signupToPaidRate}% signup to paid rate
            </p>
          </article>
        </section>
      </div>
    )
  }

  // --- ORGANIZATION / TEAM: MERCURY BALANCE SPLIT ---
  const styles = orgStyles
  const isLoading =
    (isPreview && (previewLoading || previewSimulation === "loading")) ||
    (!isPreview && organizationSearchPending)
  const isError =
    (isPreview && previewSimulation === "error") || organizationError

  const previewStats: ExtendedOrganizationKpiStats = {
    ...getDummyAffiliateStats(displayCurrency),
    totalAmount: 12450,
    totalAffiliates: 28,
    pendingAffiliates: 3,
    totalLinks: 41,
    totalLeads: 126,
    availableUnpaid: 640,
    heldUnpaid: 120,
    flaggedInvoicesCount: 2,
    comparison: {
      revenueChange: "+16%",
      commissionChange: "+12%",
      visitorsChange: "+12%",
      signupsChange: "+8%",
      salesChange: "+24%",
      days: 30,
    },
  }

  const stats: ExtendedOrganizationKpiStats | null = isPreview
    ? previewSimulation === "empty"
      ? null
      : previewStats
    : ((organizationSearchData?.[0] as
        | ExtendedOrganizationKpiStats
        | undefined) ?? null)

  const fmtMoney = (amount: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: displayCurrency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)

  const totalAmount = stats?.totalAmount ?? 0
  const { whole, cents } = splitCurrency(totalAmount, displayCurrency)
  const totalVisitors = stats?.totalVisitors ?? 0
  const totalSignups = stats?.totalSignups ?? 0
  const clickToSignupRate = stats?.clickToSignupRate ?? 0
  const signupToPaidRate = stats?.signupToPaidRate ?? 0

  if (isLoading) {
    return (
      <div className={styles.pageStack} aria-busy="true">
        <div className={styles.mercuryGrid}>
          <div className={styles.card}>
            <Skeleton lines={3} label="Loading revenue summary" />
          </div>
          <div className={styles.card}>
            <Skeleton lines={5} label="Loading program summary" />
          </div>
        </div>
        <div className={styles.stripGrid}>
          {[0, 1, 2].map((idx) => (
            <div key={idx} className={styles.stripCard}>
              <Skeleton lines={2} label="Loading metric" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <Alert tone="danger" title="Could not load program summary">
        {String(organizationError || "Please try again in a moment.")}
      </Alert>
    )
  }

  return (
    <div className={styles.pageStack}>
      <section className={styles.mercuryGrid} aria-label="Revenue summary">
        <article
          className={`${styles.card} ${isPreview ? affStyles.cardWithPreview : ""}`}
          style={cardCustomStyle}
        >
          <div className={styles.heroTop}>
            <span
              className={styles.stripLabel}
              style={{
                color:
                  kpiCard.cardSecondaryTextColor ||
                  cardHeaderPrimaryTextColor ||
                  undefined,
              }}
            >
              Attributed revenue
            </span>
            {stats?.comparison?.revenueChange && (
              <Badge
                tone={deltaTone(stats.comparison.revenueChange)}
                size="sm"
              >
                {stats.comparison.revenueChange} vs previous period
              </Badge>
            )}
          </div>

          <div className={affStyles.heroAmountRow}>
            <span
              className={styles.heroAmount}
              style={{
                color: kpiCard.cardPrimaryTextColor || undefined,
              }}
            >
              {whole}
              <span className={styles.heroCents}>{cents}</span>
            </span>
          </div>

          <p className={styles.cardMeta}>
            {stats?.comparison?.days
              ? `Last ${stats.comparison.days} days (${displayCurrency})`
              : `Selected reporting range (${displayCurrency})`}
          </p>

          {isPreview && (
            <>
              <div className={affStyles.previewBottomLeft}>
                <DashboardCardCustomizationOptions
                  triggerSize="w-6 h-6"
                  dropdownSize="w-[150px]"
                />
              </div>
              <div className={affStyles.previewBottomRight}>
                <KpiCardCustomizationOptions
                  triggerSize="w-6 h-6"
                  dropdownSize="w-[180px]"
                />
              </div>
            </>
          )}
        </article>

        <article className={styles.card} style={cardCustomStyle}>
          <div className={styles.cardHeader}>
            <h2
              className={styles.cardTitle}
              style={{ color: cardHeaderPrimaryTextColor || undefined }}
            >
              Program summary
            </h2>
            {isPreview && (
              <DashboardThemeCustomizationOptions
                name="cardHeaderPrimaryTextColor"
                buttonSize="w-4 h-4"
              />
            )}
          </div>

          <dl className={styles.summaryList}>
            <div className={styles.summaryRow}>
              <dt>Total affiliates</dt>
              <dd>
                {(stats?.totalAffiliates ?? 0).toLocaleString("en-US")}
                {(stats?.pendingAffiliates ?? 0) > 0
                  ? ` (${stats?.pendingAffiliates} pending)`
                  : ""}
              </dd>
            </div>
            <div className={styles.summaryRow}>
              <dt>Tracking links</dt>
              <dd>{(stats?.totalLinks ?? 0).toLocaleString("en-US")}</dd>
            </div>
            <div className={styles.summaryRow}>
              <dt>Affiliate commission</dt>
              <dd>{fmtMoney(stats?.totalCommission ?? 0)}</dd>
            </div>
            <div className={styles.summaryRow}>
              <dt>Paid to affiliates</dt>
              <dd>{fmtMoney(stats?.totalCommissionPaid ?? 0)}</dd>
            </div>
            <div className={styles.summaryRow}>
              <dt>Unpaid balance</dt>
              <dd>{fmtMoney(stats?.totalCommissionUnpaid ?? 0)}</dd>
            </div>
          </dl>
        </article>
      </section>

      <section className={styles.stripGrid} aria-label="Traffic metrics">
        <article className={styles.stripCard} style={cardCustomStyle}>
          <div className={styles.stripTop}>
            <span className={styles.stripLabel}>Clicks</span>
            {stats?.comparison?.visitorsChange && (
              <Badge
                tone={deltaTone(stats.comparison.visitorsChange)}
                size="sm"
              >
                {stats.comparison.visitorsChange}
              </Badge>
            )}
          </div>
          <p className={styles.stripValue}>
            {totalVisitors.toLocaleString("en-US")}
          </p>
          <p className={styles.cardMeta}>
            {stats?.totalLinks ?? 0} active tracking links
          </p>
        </article>

        <article className={styles.stripCard} style={cardCustomStyle}>
          <div className={styles.stripTop}>
            <span className={styles.stripLabel}>Signups</span>
            {stats?.comparison?.signupsChange && (
              <Badge
                tone={deltaTone(stats.comparison.signupsChange)}
                size="sm"
              >
                {stats.comparison.signupsChange}
              </Badge>
            )}
          </div>
          <p className={styles.stripValue}>
            {totalSignups.toLocaleString("en-US")}
          </p>
          <p className={styles.cardMeta}>
            {clickToSignupRate}% click to signup rate
          </p>
        </article>

        <article className={styles.stripCard} style={cardCustomStyle}>
          <div className={styles.stripTop}>
            <span className={styles.stripLabel}>Paid conversions</span>
            {stats?.comparison?.salesChange && (
              <Badge
                tone={deltaTone(stats.comparison.salesChange)}
                size="sm"
              >
                {stats.comparison.salesChange}
              </Badge>
            )}
          </div>
          <p className={styles.stripValue}>
            {(stats?.totalPaidReferrals ?? 0).toLocaleString("en-US")}
          </p>
          <p className={styles.cardMeta}>
            {signupToPaidRate}% signup to paid rate
          </p>
        </article>
      </section>
    </div>
  )
}

export default Cards
