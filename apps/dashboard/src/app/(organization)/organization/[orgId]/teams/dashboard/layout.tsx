import React from "react"
import {
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { OrgIdProps } from "@/lib/types/organization/orgId"
import { getValidatedOrgFromParams } from "@/util/getValidatedOrgFromParams"
import { requireTeamWithOrg } from "@/lib/server/auth/authGuards"
import TeamDashboardSidebar from "@/components/TeamDashboardSidebar"
import { ErrorCard } from "@/components/ui-custom/ErrorCard"
import { getTeamData } from "@/lib/server/team/getTeamData"
import { getTeamOrgSettings } from "@/lib/server/team/getTeamOrgSettings"
import { checkVersion } from "@/lib/server/organization/check-update"
import { SystemUpdate } from "@/components/ui-custom/SystemUpdate"
import styles from "@/components/pages/Dashboard/org-dashboard.module.css"

interface TeamDashboardLayoutProps extends OrgIdProps {
  children: React.ReactNode
}

export default async function DashboardLayout({
  children,
  params,
}: TeamDashboardLayoutProps) {
  const orgId = await getValidatedOrgFromParams({ params })
  await requireTeamWithOrg(orgId)
  const teamResponse = await getTeamData(orgId)
  const team = teamResponse.ok ? teamResponse.data : null
  const orgResponse = await getTeamOrgSettings(orgId)
  if (!orgResponse.ok) {
    return <ErrorCard message={orgResponse.error || "Something went wrong"} />
  }

  const isSelfHosted = process.env.NEXT_PUBLIC_SELF_HOSTED === "true"
  const updateResult = isSelfHosted ? await checkVersion() : null
  const updateInfo = updateResult?.ok ? updateResult.data : null

  return (
    <SidebarProvider affiliate={false} orgId={orgId}>
      <TeamDashboardSidebar
        orgId={orgId}
        TeamData={team}
        orgName={orgResponse.data.name}
        updateInfo={updateInfo}
      />
      <SidebarInset
        className={`relative flex w-full flex-1 flex-col overflow-x-clip ${styles.dashboardInset}`}
      >
        <div className={styles.mobileTriggerRow}>
          <SidebarTrigger />
        </div>
        <div className={styles.dashboardContainer}>
          <SystemUpdate variant="banner" updateInfo={updateInfo} />
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
