import React from "react"
import {
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import OrganizationDashboardSidebar from "@/components/OrganizationDashboardSidebar"
import { OrgIdProps } from "@/lib/types/organization/orgId"
import { getValidatedOrgFromParams } from "@/util/getValidatedOrgFromParams"
import { getUserPlan } from "@/lib/server/organization/getUserPlan"
import { requireOrganizationWithOrg } from "@/lib/server/auth/authGuards"
import { getUserOrgs } from "@/lib/server/organization/getUserOrgs"
import { SubscriptionStatusBanner } from "@/components/ui-custom/SubscriptionStatusBanner"
import { getUserData } from "@/lib/server/organization/getUserProfile"
import { checkVersion } from "@/lib/server/organization/check-update"
import { SystemUpdate } from "@/components/ui-custom/SystemUpdate"
import { getLicense } from "@/lib/server/organization/getLicense"
import { EmailVerificationWrapper } from "@/components/ui-custom/EmailVerificationWrapper"
import styles from "@/components/pages/Dashboard/org-dashboard.module.css"

interface OrganizationDashboardLayoutProps extends OrgIdProps {
  children: React.ReactNode
}

export default async function DashboardLayout({
  children,
  params,
}: OrganizationDashboardLayoutProps) {
  const orgId = await getValidatedOrgFromParams({ params })
  const decoded = await requireOrganizationWithOrg(orgId)
  const plan = await getUserPlan()
  const orgs = await getUserOrgs(decoded.id)
  const userResponse = await getUserData()
  const user = userResponse.ok ? userResponse.data : null
  const isSelfHosted = process.env.NEXT_PUBLIC_SELF_HOSTED === "true"
  const updateResult = isSelfHosted ? await checkVersion() : null
  const updateInfo = updateResult?.ok ? updateResult.data : null
  const licenseResult = await getLicense()
  const licenseData = licenseResult?.ok ? licenseResult.data : null

  return (
    <SidebarProvider affiliate={false} orgId={orgId}>
      <OrganizationDashboardSidebar
        orgId={orgId}
        plan={plan}
        orgs={orgs}
        UserData={user}
        updateInfo={updateInfo}
        license={licenseData}
      />
      <SidebarInset
        className={`relative flex w-full flex-1 flex-col overflow-x-clip ${styles.dashboardInset}`}
      >
        <div className={styles.mobileTriggerRow}>
          <SidebarTrigger />
        </div>
        <div className={styles.dashboardContainer}>
          <SystemUpdate variant="banner" updateInfo={updateInfo} />
          <EmailVerificationWrapper orgId={orgId} plan={plan} user={user} />
          <SubscriptionStatusBanner plan={plan} orgId={orgId} />
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
