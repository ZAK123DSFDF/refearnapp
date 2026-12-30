import React from "react"
import { Metadata } from "next"
import { getValidatedOrgFromParams } from "@/util/getValidatedOrgFromParams"
import { OrgIdProps } from "@/lib/types/organization/orgId"
import { buildMetadata } from "@/util/BuildMetadata"
import { AffiliateDateRangeControl } from "@/components/ui-custom/AffiliateDateRangeControl"
import styles from "@/components/pages/Dashboard/org-dashboard.module.css"

interface AnalyticsLayoutProps {
  children: React.ReactNode
  params: Promise<{ orgId: string }>
  cards: React.ReactNode
  charts: React.ReactNode
  referrers: React.ReactNode
  topAffiliates: React.ReactNode
}

export async function generateMetadata({
  params,
}: OrgIdProps): Promise<Metadata> {
  const orgId = await getValidatedOrgFromParams({ params })
  return buildMetadata({
    title: "RefearnApp | Team analytics",
    description: "Team affiliate analytics",
    url: `https://refearnapp.com/organization/${orgId}/teams/dashboard/analytics`,
    indexable: false,
  })
}

export default async function AnalyticsLayout({
  children,
  params,
  cards,
  charts,
  referrers,
  topAffiliates,
}: AnalyticsLayoutProps) {
  await getValidatedOrgFromParams({ params })
  return (
    <div className={styles.pageStack}>
      <header className={styles.headerRow}>
        <div className={styles.headerCopy}>
          <h1 className={styles.pageTitle}>Program overview</h1>
          <p className={styles.pageSubtitle}>
            Attributed revenue, payouts, traffic sources, and top partners.
          </p>
        </div>
        <div className={styles.headerActions}>
          <AffiliateDateRangeControl affiliate={false} />
        </div>
      </header>

      {children}
      {cards}
      <div className={styles.chartsGrid}>
        {charts}
        {referrers}
      </div>
      {topAffiliates}
    </div>
  )
}
