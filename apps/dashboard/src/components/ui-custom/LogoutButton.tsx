"use client"

import { Button } from "@/components/arc/button/button"
import { UseMutationResult } from "@tanstack/react-query"
import { logoutButtonCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import { useAtomValue } from "jotai"
import { LogoutButtonCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/LogoutButtonCustomizationOptions"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

type LogoutButtonProps = {
  logoutMutation: UseMutationResult<any, any, void>
  affiliate: boolean
  isPreview?: boolean
}

export function LogoutButton({
  logoutMutation,
  affiliate,
  isPreview,
}: LogoutButtonProps) {
  const {
    logoutButtonBackgroundColor,
    logoutButtonTextColor,
    logoutButtonDisabledBackgroundColor,
    logoutButtonDisabledTextColor,
  } = useAtomValue(logoutButtonCustomizationAtom)

  const isPending = logoutMutation.isPending
  const customBg = affiliate
    ? isPending
      ? logoutButtonDisabledBackgroundColor || undefined
      : logoutButtonBackgroundColor || undefined
    : undefined
  const customColor = affiliate
    ? isPending
      ? logoutButtonDisabledTextColor || undefined
      : logoutButtonTextColor || undefined
    : undefined

  return (
    <div className={styles.inlineControl}>
      {isPreview && <LogoutButtonCustomizationOptions size="w-6 h-6" />}
      <Button
        type="button"
        variant="danger"
        size="sm"
        loading={isPending}
        onClick={() => logoutMutation.mutate()}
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
        {isPending ? "Signing out" : "Sign out"}
      </Button>
    </div>
  )
}
