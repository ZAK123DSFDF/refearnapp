"use client"

import React from "react"
import { useAtomValue } from "jotai"
import { Button } from "@/components/arc/button/button"
import { DashboardButtonCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardButtonCustomizationOptions"
import { dashboardButtonCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

interface ProfileCardFooterProps {
  updateProfile: {
    isPending: boolean
  }
  isFormUnchanged: boolean
  affiliate: boolean
  isPreview?: boolean
}

export default function ProfileCardFooter({
  updateProfile,
  isFormUnchanged,
  affiliate = false,
  isPreview = false,
}: ProfileCardFooterProps) {
  const dashboardButton = useAtomValue(dashboardButtonCustomizationAtom)
  const isDisabled = updateProfile.isPending || isFormUnchanged

  const customBg = isDisabled
    ? (affiliate && dashboardButton.dashboardButtonDisabledBackgroundColor) ||
      undefined
    : (affiliate && dashboardButton.dashboardButtonBackgroundColor) || undefined
  const customColor = isDisabled
    ? (affiliate && dashboardButton.dashboardButtonDisabledTextColor) ||
      undefined
    : (affiliate && dashboardButton.dashboardButtonTextColor) || undefined

  return (
    <div className={styles.inlineControl}>
      {isPreview && (
        <DashboardButtonCustomizationOptions triggerSize="w-6 h-6" />
      )}
      <Button
        form="profile-form"
        type="submit"
        loading={updateProfile.isPending}
        disabled={isFormUnchanged}
        style={
          customBg || customColor
            ? {
                backgroundColor: customBg,
                borderColor: customBg,
                color: customColor,
              }
            : undefined
        }
      >
        Save changes
      </Button>
    </div>
  )
}
