"use client"

import React from "react"
import { useAtomValue } from "jotai"
import { DashboardThemeCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardThemeCustomizationOptions"
import { dashboardThemeCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

interface ProfileCardHeaderProps {
  affiliate: boolean
  isPreview?: boolean
}

export default function ProfileCardHeader({
  affiliate = false,
  isPreview = false,
}: ProfileCardHeaderProps) {
  const { cardHeaderPrimaryTextColor } = useAtomValue(
    dashboardThemeCustomizationAtom
  )

  return (
    <div className={styles.inlineControl}>
      <h2
        className={styles.cardTitle}
        style={{
          color: (affiliate && cardHeaderPrimaryTextColor) || undefined,
        }}
      >
        Account information
      </h2>
      {isPreview && (
        <DashboardThemeCustomizationOptions
          name="cardHeaderPrimaryTextColor"
          buttonSize="w-4 h-4"
        />
      )}
    </div>
  )
}
