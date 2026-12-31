"use client"

import React from "react"
import { useAtomValue } from "jotai"
import AffiliateDashboardSidebar from "@/components/AffiliateDashboardSidebar"
import Profile from "@/components/pages/Dashboard/Profile/Profile"
import PaymentTable from "@/components/pages/AffiliateDashboard/Payment/Payment"
import Links from "@/components/pages/AffiliateDashboard/Links/Links"
import AffiliateOverview from "@/components/pages/AffiliateDashboard/AffiliateOverview/AffiliateOverview"
import AffiliateReferralsTable from "@/components/pages/AffiliateDashboard/referrals/AffiliateReferralTable"
import AffiliateCouponsTable from "@/components/pages/AffiliateDashboard/AffiliateCoupon/affiliateCouponTable"
import { DashboardThemeCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardThemeCustomizationOptions"
import { MissingPaypalEmailCard } from "@/components/ui-custom/MissingPayoutEmailCard"
import { DomainHeader } from "@/components/ui-custom/DomainHeader"
import { Alert } from "@/components/arc/alert/alert"
import { dashboardThemeCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import { dummyProfileData } from "@/lib/types/organization/previewData"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

export function DashboardCustomization({
  orgId,
  domain,
  selectedPage,
  setSelectedPage,
}: {
  orgId: string
  domain?: string
  selectedPage: string
  setSelectedPage: (selectedPage: string) => void
}) {
  const { mainBackgroundColor } = useAtomValue(dashboardThemeCustomizationAtom)

  if (!orgId) {
    return (
      <Alert tone="danger" title="Invalid organization ID">
        Reload the page and try again.
      </Alert>
    )
  }

  return (
    <section className={orgStyles.card}>
      {domain && (
        <DomainHeader
          domain={domain}
          route={
            selectedPage === "dashboard"
              ? `/${selectedPage}`
              : `/dashboard/${selectedPage}`
          }
        />
      )}

      <div className={styles.previewFrame}>
        <AffiliateDashboardSidebar
          affiliate
          orgId={orgId}
          isPreview
          currentPage={selectedPage}
          onSelectPage={(page: any) => setSelectedPage(page)}
        />
        <div
          data-preview-canvas
          className={styles.previewCanvas}
          style={{ backgroundColor: mainBackgroundColor || undefined }}
        >
          <DashboardThemeCustomizationOptions name="mainBackgroundColor" />
          <div className={orgStyles.pageStack}>
            {selectedPage !== "profile" && (
              <MissingPaypalEmailCard
                orgId={orgId}
                affiliate
                isPreview
                onOpenProfile={() => setSelectedPage("profile")}
              />
            )}
            {selectedPage === "dashboard" && (
              <AffiliateOverview orgId={orgId} affiliate isPreview />
            )}
            {selectedPage === "links" && (
              <Links orgId={orgId} affiliate isPreview />
            )}
            {selectedPage === "referrals" && (
              <AffiliateReferralsTable orgId={orgId} isPreview affiliate />
            )}
            {selectedPage === "coupons" && (
              <AffiliateCouponsTable orgId={orgId} isPreview affiliate />
            )}
            {selectedPage === "payment" && (
              <PaymentTable orgId={orgId} affiliate isPreview />
            )}
            {selectedPage === "profile" && (
              <Profile
                orgId={orgId}
                affiliate
                AffiliateData={dummyProfileData}
                isPreview
              />
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
