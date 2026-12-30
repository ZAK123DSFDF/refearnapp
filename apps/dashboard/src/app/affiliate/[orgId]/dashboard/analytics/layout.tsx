import React from "react"
import { Metadata } from "next"
import { MissingPaypalEmailCard } from "@/components/ui-custom/MissingPayoutEmailCard"
import { AffiliateDateRangeControl } from "@/components/ui-custom/AffiliateDateRangeControl"
import { getValidatedOrgFromParams } from "@/util/getValidatedOrgFromParams"
import { getOrganization } from "@/lib/server/organization/getOrganization"
import { getOrgBaseUrl } from "@/lib/server/organization/getOrgBaseUrl"
import { buildMetadata } from "@/util/BuildMetadata"
import { OrgIdProps } from "@/lib/types/organization/orgId"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

interface AnalyticsLayoutProps {
  children: React.ReactNode
  params: Promise<{ orgId: string }>
  cards: React.ReactNode
  charts: React.ReactNode
  referrers: React.ReactNode
}

export async function generateMetadata({
  params,
}: OrgIdProps): Promise<Metadata> {
  const orgId = await getValidatedOrgFromParams({ params })
  const org = await getOrganization(orgId)
  const orgBaseUrl = await getOrgBaseUrl(org.id)
  return buildMetadata({
    title: `${org.name} | Affiliate Dashboard`,
    description: org.description ?? `Affiliate dashboard for ${org.name}`,
    url: `${orgBaseUrl}/dashboard/analytics`,
    icon: org.logoUrl ?? "/refearnapp.svg",
    siteName: org.name,
    image: org.openGraphUrl ?? "/opengraph-update.png",
    indexable: false,
  })
}

export default async function AnalyticsLayout({
  children,
  params,
  cards,
  charts,
  referrers,
}: AnalyticsLayoutProps) {
  const orgId = await getValidatedOrgFromParams({ params })

  return (
    <div className={styles.pageStack}>
      <header className={styles.headerRow}>
        <div className={styles.headerCopy}>
          <h1 className={styles.pageTitle}>Affiliate overview</h1>
          <p className={styles.pageSubtitle}>
            Track earnings, clicks, signups, and payout availability.
          </p>
        </div>
        <div className={styles.headerActions}>
          <AffiliateDateRangeControl affiliate />
        </div>
      </header>

      {children}
      <MissingPaypalEmailCard affiliate orgId={orgId} />
      {cards}
      <div className={styles.chartsGrid}>
        {charts}
        {referrers}
      </div>
    </div>
  )
}
