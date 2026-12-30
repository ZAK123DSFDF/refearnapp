import type { CSSProperties } from "react"
import { useAtomValue } from "jotai"
import { dashboardCardCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import { getShadowWithColor } from "@/util/GetShadowWithColor"
import { toValidShadowSize } from "@/util/ValidateShadowColor"

export function useDashboardCard(affiliate: boolean): CSSProperties {
  const {
    dashboardCardShadow,
    dashboardCardShadowColor,
    dashboardCardBorder,
    dashboardCardBorderColor,
    dashboardCardBackgroundColor,
    dashboardCardShadowThickness,
  } = useAtomValue(dashboardCardCustomizationAtom)

  if (!affiliate) return {}

  return {
    backgroundColor: dashboardCardBackgroundColor || undefined,
    boxShadow: dashboardCardShadow
      ? getShadowWithColor(
          toValidShadowSize(dashboardCardShadowThickness),
          dashboardCardShadowColor || "rgba(0, 0, 0, 0.04)"
        )
      : undefined,
    border: dashboardCardBorder
      ? `1px solid ${dashboardCardBorderColor || "var(--border)"}`
      : undefined,
  }
}
