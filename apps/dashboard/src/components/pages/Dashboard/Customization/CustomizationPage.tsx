"use client"

import React, { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { useAtom, useAtomValue } from "jotai"
import { Button } from "@/components/arc/button/button"
import { Switch } from "@/components/arc/switch/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/arc/tabs/tabs"
import { AuthCustomization } from "@/components/pages/Dashboard/Customization/AuthCustomization"
import { DashboardCustomization } from "@/components/pages/Dashboard/Customization/DashboardCustomization"
import { ToastCustomization } from "@/components/ui-custom/Customization/ToastCustomization"
import { saveCustomizationsAction } from "@/app/(organization)/organization/[orgId]/dashboard/customization/action"
import { saveTeamCustomizationsAction } from "@/app/(organization)/organization/[orgId]/teams/dashboard/customization/action"
import { authHasChangesAtom } from "@/store/AuthChangesAtom"
import { dashboardHasChangesAtom } from "@/store/DashboardChangesAtom"
import { useLiveCustomizations } from "@/store/LiveCustomizationAtom"
import { GlobalCustomizationProvider } from "@/components/pages/Dashboard/Customization/GlobalCustomizationProvider"
import { showMissingPaypalAtom } from "@/store/MissingPaypalAtom"
import { useActiveDomain } from "@/hooks/useActiveDomain"
import { AppResponse, useAppMutation } from "@/hooks/useAppMutation"
import { previewSimulationAtom } from "@/store/PreviewSimulationAtom"
import { useVerifyTeamSession } from "@/hooks/useVerifyTeamSession"
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"
import { SimulationInfoCard } from "@/components/ui-custom/SimulationInfoCard"
import { showNotificationAtom } from "@/store/ShowNotificationAtom"
import { registrationHasChangesAtom } from "@/store/RegistrationSettingsAtom"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

export default function CustomizationPage({
  orgId,
  isTeam = false,
}: {
  orgId: string
  isTeam?: boolean
}) {
  const [mainTab, setMainTab] = useState("sidebar")
  const [selectedPage, setSelectedPage] = useState("dashboard")
  const [tab, setTab] = useState("login")
  const { domainName } = useActiveDomain(orgId)
  useVerifyTeamSession(orgId, isTeam)

  const authHasChanges = useAtomValue(authHasChangesAtom)
  const dashboardHasChanges = useAtomValue(dashboardHasChangesAtom)
  const regHasChanges = useAtomValue(registrationHasChangesAtom)
  const [showNotification, setShowNotification] = useAtom(showNotificationAtom)
  const [showMissingPaypal, setShowMissingPaypal] = useAtom(
    showMissingPaypalAtom
  )
  const [previewSimulation, setPreviewSimulation] = useAtom(
    previewSimulationAtom
  )
  const hasChanges = authHasChanges || dashboardHasChanges || regHasChanges
  const liveCustomizations = useLiveCustomizations()
  const queryClient = useQueryClient()

  const mutation = useAppMutation<AppResponse, void>(
    async () => {
      if (!hasChanges) {
        return { ok: true, message: "No changes to save." }
      }
      const saveFn = isTeam
        ? saveTeamCustomizationsAction
        : saveCustomizationsAction
      return saveFn(orgId, liveCustomizations)
    },
    {
      onSuccess: async (res) => {
        if (res.ok) {
          await queryClient.invalidateQueries({
            queryKey: ["customizations", "both", orgId],
          })
          await queryClient.invalidateQueries({
            queryKey: ["organization-data", orgId],
          })
        }
      },
    }
  )

  const router = useRouter()
  const searchParams = useSearchParams()
  useEffect(() => {
    if (searchParams.size > 0) {
      router.replace("?", { scroll: false })
    }
  }, [router, searchParams.size])

  return (
    <GlobalCustomizationProvider affiliate orgId={orgId}>
      <div className={orgStyles.pageStack}>
        <header className={orgStyles.headerRow}>
          <div className={orgStyles.headerCopy}>
            <h1 className={orgStyles.pageTitle}>Customize affiliate portal</h1>
            <p className={orgStyles.pageSubtitle}>
              Adjust colors, layout, and preview states to match your brand.
            </p>
          </div>
          <div className={orgStyles.headerActions}>
            <Button
              type="button"
              loading={mutation.isPending}
              disabled={!hasChanges}
              onClick={() => mutation.mutate()}
            >
              {mutation.isPending ? "Saving" : "Save customizations"}
            </Button>
          </div>
        </header>

        <ToastCustomization />

        <Tabs value={mainTab} onValueChange={setMainTab}>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              marginBottom: 16,
            }}
          >
            <TabsList>
              <TabsTrigger value="sidebar">Dashboard</TabsTrigger>
              <TabsTrigger value="auth">Auth pages</TabsTrigger>
            </TabsList>

            {mainTab === "sidebar" && (
              <div className={styles.switchBar}>
                <Switch
                  label="Missing PayPal card"
                  checked={showMissingPaypal}
                  onCheckedChange={setShowMissingPaypal}
                />
                <Switch
                  label="Loading"
                  checked={previewSimulation === "loading"}
                  onCheckedChange={(checked) =>
                    setPreviewSimulation(checked ? "loading" : "none")
                  }
                  disabled={
                    previewSimulation === "error" ||
                    previewSimulation === "empty"
                  }
                />
                <Switch
                  label="Error"
                  checked={previewSimulation === "error"}
                  onCheckedChange={(checked) =>
                    setPreviewSimulation(checked ? "error" : "none")
                  }
                  disabled={
                    previewSimulation === "loading" ||
                    previewSimulation === "empty"
                  }
                />
                <Switch
                  label="Empty"
                  checked={previewSimulation === "empty"}
                  onCheckedChange={(checked) =>
                    setPreviewSimulation(checked ? "empty" : "none")
                  }
                  disabled={
                    previewSimulation === "loading" ||
                    previewSimulation === "error"
                  }
                />
                <Switch
                  label="Notifications"
                  checked={showNotification}
                  onCheckedChange={setShowNotification}
                />
              </div>
            )}
          </div>

          {mainTab === "auth" && tab === "login" && (
            <SimulationInfoCard
              className="mb-4"
              errorMessage="Enter password incorrect123 to simulate an error."
              successMessage="Enter any other password to simulate success."
            />
          )}
          {mainTab === "auth" && tab === "signup" && (
            <SimulationInfoCard
              className="mb-4"
              errorMessage="Enter email already@used.com to simulate an error."
              successMessage="Enter any other email to simulate success."
            />
          )}
          {mainTab === "auth" && tab === "forgot-password" && (
            <SimulationInfoCard
              className="mb-4"
              errorMessage="Enter email notfound@gmail.com to simulate an error."
              successMessage="Enter any other email to simulate success."
            />
          )}
          {mainTab === "auth" && tab === "reset-password" && (
            <SimulationInfoCard
              className="mb-4"
              errorMessage="Enter password notcorrect123 to simulate an error."
              successMessage="Enter any other password to simulate success."
            />
          )}
          {mainTab === "sidebar" && selectedPage === "profile" && (
            <SimulationInfoCard
              className="mb-4"
              errorMessage="Enter any password except correct123 to simulate an error."
              successMessage="Enter correct123 to simulate a successful password update."
            />
          )}

          <TabsContent value="sidebar">
            <SidebarProvider affiliate orgId={orgId}>
              <div style={{ width: "100%", minWidth: 0 }}>
                <div className="md:hidden mb-2">
                  <SidebarTrigger affiliate />
                </div>
                <DashboardCustomization
                  orgId={orgId}
                  domain={domainName}
                  selectedPage={selectedPage}
                  setSelectedPage={setSelectedPage}
                />
              </div>
            </SidebarProvider>
          </TabsContent>

          <TabsContent value="auth">
            <SidebarProvider affiliate orgId={orgId}>
              <div style={{ width: "100%", minWidth: 0 }}>
                <AuthCustomization
                  orgId={orgId}
                  setMainTab={setMainTab}
                  domain={domainName}
                  tab={tab}
                  setTab={setTab}
                />
              </div>
            </SidebarProvider>
          </TabsContent>
        </Tabs>
      </div>
    </GlobalCustomizationProvider>
  )
}
