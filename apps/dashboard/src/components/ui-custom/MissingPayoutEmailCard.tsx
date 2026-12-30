"use client"

import React from "react"
import { useAtomValue } from "jotai"
import { Alert } from "@/components/arc/alert/alert"
import { Button } from "@/components/arc/button/button"
import { DashboardCardCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardCardCustomizationOptions"
import { DashboardThemeCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardThemeCustomizationOptions"
import { DashboardButtonCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardButtonCustomizationOptions"
import {
  dashboardButtonCustomizationAtom,
  dashboardThemeCustomizationAtom,
} from "@/store/DashboardCustomizationAtom"
import { useAffiliatePath } from "@/hooks/useUrl"
import { useAppQuery } from "@/hooks/useAppQuery"
import { api } from "@/lib/apiClient"
import { showMissingPaypalAtom } from "@/store/MissingPaypalAtom"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

type MissingPaypalEmailCardProps = {
  orgId: string
  affiliate: boolean
  isPreview?: boolean
  onOpenProfile?: () => void
}

export function MissingPaypalEmailCard({
  orgId,
  affiliate,
  isPreview = false,
  onOpenProfile,
}: MissingPaypalEmailCardProps) {
  const showMissingPaypal = useAtomValue(showMissingPaypalAtom)
  const { goTo } = useAffiliatePath(orgId)
  const { missingPaypalHeaderColor, missingPaypalDescriptionColor } =
    useAtomValue(dashboardThemeCustomizationAtom)
  const { dashboardButtonTextColor, dashboardButtonBackgroundColor } =
    useAtomValue(dashboardButtonCustomizationAtom)

  const { data, isPending: isLoading } = useAppQuery(
    ["affiliatePaymentMethod", orgId],
    (id) => api.affiliate.dashboard.profile.paymentMethod([id]),
    [orgId] as const,
    { enabled: !isPreview && affiliate && !!orgId }
  )

  if (isPreview) {
    if (!showMissingPaypal) return null
  } else {
    if (isLoading || data?.paypalEmail) return null
  }

  const handleAddPayPal = () => {
    if (isPreview && typeof onOpenProfile === "function") {
      onOpenProfile()
      return
    }
    goTo("dashboard/profile")
  }

  return (
    <div
      className={styles.missingCardWrap}
      style={
        {
          ...(affiliate && missingPaypalHeaderColor
            ? { "--foreground": missingPaypalHeaderColor }
            : {}),
          ...(affiliate && missingPaypalDescriptionColor
            ? { "--text-secondary": missingPaypalDescriptionColor }
            : {}),
        } as React.CSSProperties
      }
    >
      <Alert tone="warning" title="No PayPal email added">
        <span>Add a payout email so commissions can be sent to you.</span>
        <div className={styles.missingActions}>
          <Button
            size="sm"
            variant="secondary"
            onClick={handleAddPayPal}
            style={{
              backgroundColor:
                (affiliate && dashboardButtonBackgroundColor) || undefined,
              borderColor:
                (affiliate && dashboardButtonBackgroundColor) || undefined,
              color: (affiliate && dashboardButtonTextColor) || undefined,
            }}
          >
            Add payout email
          </Button>
          {isPreview && affiliate && (
            <>
              <DashboardThemeCustomizationOptions
                name="missingPaypalHeaderColor"
                showLabel={false}
                buttonSize="w-4 h-4"
              />
              <DashboardThemeCustomizationOptions
                name="missingPaypalDescriptionColor"
                showLabel={false}
                buttonSize="w-4 h-4"
              />
              <DashboardButtonCustomizationOptions
                triggerSize="w-6 h-6"
                dropdownSize="w-[150px]"
                onlyShowEnabled
              />
              <DashboardCardCustomizationOptions
                triggerSize="w-6 h-6"
                dropdownSize="w-[150px]"
              />
            </>
          )}
        </div>
      </Alert>
    </div>
  )
}
