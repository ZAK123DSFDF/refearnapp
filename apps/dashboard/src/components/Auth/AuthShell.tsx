"use client"

import type { ReactNode } from "react"
import { useAtomValue } from "jotai"
import { themeCustomizationAtom } from "@/store/AuthCustomizationAtom"
import { useAuthCard } from "@/hooks/useAuthCard"
import { useContrastColor } from "@/hooks/useContrastColor"
import { useBrandingPreference } from "@/hooks/useBrandingPreference"
import { OrgHeader } from "@/components/ui-custom/OrgHeader"
import { PoweredByBranding } from "@/components/ui-custom/PoweredByBranding"
import { CardCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/CardCustomizationOptions"
import { ThemeCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/ThemeCustomizationOptions"
import { ButtonCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/ButtonCustomizationOptions"
import styles from "./auth.module.css"

type AuthShellProps = {
  orgId?: string
  affiliate: boolean
  isPreview?: boolean
  showHeader?: boolean
  noHeaderRedirect?: boolean
  wide?: boolean
  centered?: boolean
  showButtonOptionsInPreview?: boolean
  footer?: ReactNode
  children: ReactNode
}

export function AuthShell({
  orgId,
  affiliate,
  isPreview = false,
  showHeader = false,
  noHeaderRedirect = false,
  wide = false,
  centered = false,
  showButtonOptionsInPreview = false,
  footer,
  children,
}: AuthShellProps) {
  const { backgroundColor } = useAtomValue(themeCustomizationAtom)
  const authCardStyle = useAuthCard(affiliate)
  const contrastColor = useContrastColor(backgroundColor)
  const { showBranding, isLoading: brandingLoading } = useBrandingPreference(
    orgId,
    affiliate
  )

  return (
    <main
      className={styles.page}
      style={{
        backgroundColor: (affiliate && backgroundColor) || undefined,
      }}
    >
      <div className={`${styles.column} ${wide ? styles.columnWide : ""}`}>
        {showHeader && (
          <div className={styles.headerSlot}>
            <OrgHeader
              orgId={orgId}
              affiliate={affiliate}
              isPreview={isPreview}
              noRedirect={noHeaderRedirect}
            />
          </div>
        )}

        <section
          className={[
            styles.card,
            centered ? styles.cardStatus : "",
            isPreview ? styles.cardWithPreview : "",
          ]
            .filter(Boolean)
            .join(" ")}
          style={authCardStyle}
        >
          {children}

          {isPreview && (
            <div className={styles.previewBottomLeft}>
              <CardCustomizationOptions
                triggerSize="w-6 h-6"
                dropdownSize="w-[150px]"
              />
            </div>
          )}

          {isPreview && showButtonOptionsInPreview && (
            <div className={styles.previewBottomRight}>
              <ButtonCustomizationOptions onlyShowEnabled size="w-6 h-6" />
            </div>
          )}
        </section>

        {footer}

        {affiliate && (
          <PoweredByBranding
            color={backgroundColor ? contrastColor : undefined}
            isLoading={brandingLoading}
            showBranding={showBranding}
          />
        )}
      </div>

      {isPreview && (
        <div className={styles.previewPageBg}>
          <ThemeCustomizationOptions
            buttonSize="w-6 h-6 lg:w-8 lg:h-8"
            name="backgroundColor"
            showLabel={false}
          />
        </div>
      )}
    </main>
  )
}
