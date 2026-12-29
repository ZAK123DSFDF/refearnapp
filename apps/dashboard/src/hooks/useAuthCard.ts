import type { CSSProperties } from "react"
import { getShadowWithColor } from "@/util/GetShadowWithColor"
import { toValidShadowSize } from "@/util/ValidateShadowColor"
import { useAtomValue } from "jotai"
import { cardCustomizationAtom } from "@/store/AuthCustomizationAtom"

export function useAuthCard(affiliate: boolean): CSSProperties {
  const {
    cardShadow,
    cardShadowColor,
    cardBorder,
    cardBorderColor,
    cardBackgroundColor,
    cardShadowThickness,
  } = useAtomValue(cardCustomizationAtom)

  if (!affiliate) {
    return {}
  }

  return {
    backgroundColor: cardBackgroundColor || undefined,
    boxShadow: cardShadow
      ? getShadowWithColor(
          toValidShadowSize(cardShadowThickness),
          cardShadowColor
        )
      : undefined,
    border: cardBorder
      ? `1px solid ${cardBorderColor || "var(--border)"}`
      : "none",
  }
}
