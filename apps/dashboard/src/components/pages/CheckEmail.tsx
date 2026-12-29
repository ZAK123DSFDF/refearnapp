"use client"

import React from "react"
import { useSearchParams } from "next/navigation"
import { useAtomValue } from "jotai"
import { Mail } from "lucide-react"
import { Button } from "@/components/arc/button/button"
import { AuthShell } from "@/components/Auth/AuthShell"
import { ThemeCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/ThemeCustomizationOptions"
import {
  buttonCustomizationAtom,
  themeCustomizationAtom,
} from "@/store/AuthCustomizationAtom"
import { openEmailApp } from "@/util/OpenEmailApp"
import styles from "@/components/Auth/auth.module.css"

type Props = {
  orgId?: string
  isPreview?: boolean
  affiliate: boolean
}

const CheckEmail = ({ orgId, isPreview, affiliate }: Props) => {
  const searchParams = useSearchParams()
  const encodedEmail = searchParams.get("email") || ""
  const email = decodeURIComponent(encodedEmail)
  const { checkEmailPrimaryColor, checkEmailSecondaryColor } = useAtomValue(
    themeCustomizationAtom
  )
  const { buttonBackgroundColor, buttonTextColor } = useAtomValue(
    buttonCustomizationAtom
  )

  return (
    <AuthShell
      orgId={orgId}
      affiliate={affiliate}
      isPreview={isPreview}
      centered
      showButtonOptionsInPreview
    >
      <div className={styles.statusIconRow}>
        <Mail
          size={24}
          strokeWidth={1.75}
          className={styles.statusIcon}
          aria-hidden="true"
        />
      </div>

      <header className={styles.cardHeader}>
        <div className={styles.titleRow}>
          <h1
            className={styles.title}
            style={{
              color: (affiliate && checkEmailPrimaryColor) || undefined,
            }}
          >
            Check your email
          </h1>
          {isPreview && (
            <ThemeCustomizationOptions
              name="checkEmailPrimaryColor"
              showLabel={false}
              buttonSize="w-4 h-4"
            />
          )}
        </div>

        <p
          className={styles.subtitle}
          style={{
            color: (affiliate && checkEmailSecondaryColor) || undefined,
          }}
        >
          We sent a verification link to your inbox. Open it to continue.
        </p>

        <div className={styles.titleRow}>
          <p
            className={styles.subtitle}
            style={{
              color: (affiliate && checkEmailSecondaryColor) || undefined,
            }}
          >
            If it does not arrive, check your spam folder and try again.
          </p>
          {isPreview && (
            <ThemeCustomizationOptions
              name="checkEmailSecondaryColor"
              showLabel={false}
              buttonSize="w-4 h-4"
            />
          )}
        </div>
      </header>

      <Button
        className={styles.fullButton}
        onClick={() => openEmailApp(email, isPreview)}
        style={{
          backgroundColor: (affiliate && buttonBackgroundColor) || undefined,
          borderColor: (affiliate && buttonBackgroundColor) || undefined,
          color: (affiliate && buttonTextColor) || undefined,
        }}
      >
        Open email app
      </Button>
    </AuthShell>
  )
}

export default CheckEmail
