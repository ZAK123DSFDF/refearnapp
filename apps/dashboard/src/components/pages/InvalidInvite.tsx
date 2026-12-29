"use client"

import React from "react"
import { useAtomValue } from "jotai"
import { ShieldX } from "lucide-react"
import { AuthShell } from "@/components/Auth/AuthShell"
import { ThemeCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/ThemeCustomizationOptions"
import { themeCustomizationAtom } from "@/store/AuthCustomizationAtom"
import styles from "@/components/Auth/auth.module.css"

type Props = {
  orgId?: string
  isPreview?: boolean
  affiliate: boolean
  message?: string
}

const InvalidInvite = ({ orgId, isPreview, affiliate, message }: Props) => {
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
        <ShieldX
          size={24}
          strokeWidth={1.75}
          className={styles.statusIconDanger}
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
            Invalid invitation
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
            {message ||
              "This invitation link is invalid or expired. Ask the organization for a new invite."}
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

export default InvalidInvite
