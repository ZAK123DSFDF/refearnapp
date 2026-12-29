"use client"

import React from "react"
import { useAtomValue } from "jotai"
import { Clock } from "lucide-react"
import { AuthShell } from "@/components/Auth/AuthShell"
import { ThemeCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/ThemeCustomizationOptions"
import { themeCustomizationAtom } from "@/store/AuthCustomizationAtom"
import styles from "@/components/Auth/auth.module.css"

type Props = {
  orgId?: string
  isPreview?: boolean
  affiliate: boolean
}

const PendingApproval = ({ orgId, isPreview, affiliate }: Props) => {
  const { InvalidPrimaryCustomization, InvalidSecondaryCustomization } =
    useAtomValue(themeCustomizationAtom)

  return (
    <AuthShell
      orgId={orgId}
      affiliate={affiliate}
      isPreview={isPreview}
      centered
    >
      <div className={styles.statusIconRow}>
        <Clock
          size={24}
          strokeWidth={1.75}
          className={styles.statusIcon}
          aria-hidden="true"
          style={{
            color: (affiliate && InvalidPrimaryCustomization) || undefined,
          }}
        />
      </div>

      <header className={styles.cardHeader}>
        <div className={styles.titleRow}>
          <h1
            className={styles.title}
            style={{
              color: (affiliate && InvalidPrimaryCustomization) || undefined,
            }}
          >
            Application pending
          </h1>
          {isPreview && (
            <ThemeCustomizationOptions
              name="InvalidPrimaryCustomization"
              showLabel={false}
              buttonSize="w-4 h-4"
            />
          )}
        </div>

        <div className={styles.titleRow}>
          <p
            className={styles.subtitle}
            style={{
              color: (affiliate && InvalidSecondaryCustomization) || undefined,
            }}
          >
            Thanks for applying. We will review your application and email you
            once it is approved.
          </p>
          {isPreview && (
            <ThemeCustomizationOptions
              name="InvalidSecondaryCustomization"
              showLabel={false}
              buttonSize="w-4 h-4"
            />
          )}
        </div>
      </header>
    </AuthShell>
  )
}

export default PendingApproval
