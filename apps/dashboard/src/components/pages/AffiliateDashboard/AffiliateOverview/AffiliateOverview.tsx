"use client"

import React from "react"
import Cards from "@/components/ui-custom/Cards/Cards"
import SocialTrafficCharts from "@/components/ui-custom/Chart/DataSourceChart"
import { ChartDailyMetrics } from "@/components/ui-custom/Chart/SalesChart"
import { AffiliateDateRangeControl } from "@/components/ui-custom/AffiliateDateRangeControl"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

const AffiliateOverview = ({
  orgId,
  isPreview = false,
  affiliate = false,
}: {
  orgId: string
  isPreview?: boolean
  affiliate: boolean
}) => {
  return (
    <div className={styles.pageStack}>
      {affiliate && (
        <header className={styles.headerRow}>
          <div className={styles.headerCopy}>
            <h1 className={styles.pageTitle}>Affiliate overview</h1>
            <p className={styles.pageSubtitle}>
              Track earnings, clicks, signups, and payout availability.
            </p>
          </div>
          <div className={styles.headerActions}>
            <AffiliateDateRangeControl affiliate isPreview={isPreview} />
          </div>
        </header>
      )}
      <Cards orgId={orgId} affiliate={affiliate} isPreview={isPreview} />
      <div className={styles.chartsGrid}>
        <ChartDailyMetrics
          orgId={orgId}
          affiliate={affiliate}
          isPreview={isPreview}
        />
        <SocialTrafficCharts
          orgId={orgId}
          isPreview={isPreview}
          affiliate={affiliate}
        />
      </div>
    </div>
  )
}

export default AffiliateOverview
