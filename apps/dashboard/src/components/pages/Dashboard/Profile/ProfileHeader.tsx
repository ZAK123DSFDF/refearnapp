"use client"

import React from "react"
import { useAtomValue } from "jotai"
import { DashboardThemeCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardThemeCustomizationOptions"
import { dashboardThemeCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

interface HeaderProps {
  affiliate: boolean
  isPreview?: boolean
}

export default function ProfileHeader({
  affiliate = false,
  isPreview = false,
}: HeaderProps) {
  const dashboardTheme = useAtomValue(dashboardThemeCustomizationAtom)

  return (
    <header className={styles.headerRow}>
      <div className={styles.headerCopy}>
        <div className={styles.titleRow}>
          <h1
            className={styles.pageTitle}
            style={{
              color:
                (affiliate && dashboardTheme.dashboardHeaderNameColor) ||
                undefined,
            }}
          >
            Profile settings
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
              color:
                (affiliate && dashboardTheme.dashboardHeaderDescColor) ||
                undefined,
            }}
          >
            Manage your account details, payout email, and security.
          </p>
          {isPreview && (
            <DashboardThemeCustomizationOptions
              name="dashboardHeaderDescColor"
              buttonSize="w-4 h-4"
            />
          )}
        </div>
      </div>
    </header>
  )
}
