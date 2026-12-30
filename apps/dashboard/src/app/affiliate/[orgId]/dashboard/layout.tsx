import React from "react"
import {
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { OrgIdProps } from "@/lib/types/organization/orgId"
import AffiliateDashboardSidebar from "@/components/AffiliateDashboardSidebar"
import { getValidatedOrgFromParams } from "@/util/getValidatedOrgFromParams"
import { CustomizationProvider } from "@/app/affiliate/[orgId]/dashboard/customizationProvider"
import { requireAffiliateWithOrg } from "@/lib/server/auth/authGuards"
import { getAffiliateData } from "@/lib/server/affiliate/getAffiliateData"
import { getUnseenCouponsCount } from "@/lib/server/affiliate/getUnseenCouponsCount"
import { AffiliateSupportButton } from "@/components/ui-custom/AffiliateSupportButton"
import { getOrganization } from "@/lib/server/organization/getOrganization"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

interface AffiliateDashboardLayoutProps extends OrgIdProps {
  children: React.ReactNode
}

export default async function DashboardLayout({
  children,
  params,
}: AffiliateDashboardLayoutProps) {
  const orgId = await getValidatedOrgFromParams({ params })
  const org = await getOrganization(orgId)
  await requireAffiliateWithOrg(orgId)
  const affiliateResponse = await getAffiliateData(orgId)
  if (!affiliateResponse.ok) {
    return null
  }

  const affiliate = affiliateResponse.data
  const unseenCouponsCount = await getUnseenCouponsCount(orgId, affiliate.id)

  return (
    <CustomizationProvider affiliate orgId={orgId}>
      <SidebarProvider affiliate orgId={orgId}>
        <AffiliateDashboardSidebar
          affiliate
          orgId={orgId}
          AffiliateData={affiliate}
          unseenCouponsCount={unseenCouponsCount}
        />
        <SidebarInset
          affiliate
          className={`relative flex w-full flex-1 flex-col overflow-auto ${styles.dashboardInset}`}
        >
          <div className={styles.mobileTriggerRow}>
            <SidebarTrigger affiliate />
          </div>
          <div className={styles.dashboardContainer}>{children}</div>
          <AffiliateSupportButton
            supportEmail={org.supportEmail}
            orgName={org.name}
            affiliateEmail={affiliate.email}
          />
        </SidebarInset>
      </SidebarProvider>
    </CustomizationProvider>
  )
}
