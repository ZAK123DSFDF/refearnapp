"use client"

import React from "react"
import { useRouter } from "next/navigation"
import { useAtomValue } from "jotai"
import { CheckCircle2 } from "lucide-react"
import { Button } from "@/components/arc/button/button"
import { AuthShell } from "@/components/Auth/AuthShell"
import { ThemeCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/ThemeCustomizationOptions"
import {
  buttonCustomizationAtom,
  themeCustomizationAtom,
} from "@/store/AuthCustomizationAtom"
import { useAffiliatePath } from "@/hooks/useUrl"
import styles from "@/components/Auth/auth.module.css"

type CustomMessages = {
  signup?: string
  login?: string
  changeEmail?: string
}

type Props = {
  orgId?: string
  isPreview?: boolean
  setMainTab?: (tab: string) => void
  affiliate: boolean
  mode?: "signup" | "login" | "changeEmail"
  customMessages?: CustomMessages
  isTeam?: boolean
}

const EmailVerified = ({
  orgId,
  isPreview,
  setMainTab,
  affiliate,
  mode,
  customMessages,
  isTeam,
}: Props) => {
  const {
    emailVerifiedPrimaryColor,
    emailVerifiedSecondaryColor,
    emailVerifiedIconColor,
  } = useAtomValue(themeCustomizationAtom)
  const { buttonBackgroundColor, buttonTextColor } = useAtomValue(
    buttonCustomizationAtom
  )
  const message =
    (mode && customMessages?.[mode]) ||
    "Your email address has been verified. You can continue to your account."
  const router = useRouter()
  const { goTo } = useAffiliatePath(orgId)

  const handleClick = () => {
    if (isPreview) {
      setMainTab?.("sidebar")
      return
    }
    if (affiliate) {
      goTo("dashboard/analytics")
    } else if (isTeam) {
      router.push(`/organization/${orgId}/teams/dashboard/analytics`)
    } else if ((mode === "signup" || mode === "login") && !orgId) {
      router.push("/create-company")
    } else {
      router.push(`/organization/${orgId}/dashboard/analytics`)
    }
  }

  return (
    <AuthShell
      orgId={orgId}
      affiliate={affiliate}
      isPreview={isPreview}
      centered
      showButtonOptionsInPreview
    >
      <div className={styles.statusIconRow}>
        <CheckCircle2
          size={24}
          strokeWidth={1.75}
          className={styles.statusIconSuccess}
          aria-hidden="true"
          style={{
            color: (affiliate && emailVerifiedIconColor) || undefined,
          }}
        />
        {isPreview && (
          <ThemeCustomizationOptions
            name="emailVerifiedIconColor"
            showLabel={false}
            buttonSize="w-4 h-4"
          />
        )}
      </div>

      <header className={styles.cardHeader}>
        <div className={styles.titleRow}>
          <h1
            className={styles.title}
            style={{
              color: (affiliate && emailVerifiedPrimaryColor) || undefined,
            }}
          >
            Email verified
          </h1>
          {isPreview && (
            <ThemeCustomizationOptions
              name="emailVerifiedPrimaryColor"
              showLabel={false}
              buttonSize="w-4 h-4"
            />
          )}
        </div>

        <div className={styles.titleRow}>
          <p
            className={styles.subtitle}
            style={{
              color: (affiliate && emailVerifiedSecondaryColor) || undefined,
            }}
          >
            {message}
          </p>
          {isPreview && (
            <ThemeCustomizationOptions
              name="emailVerifiedSecondaryColor"
              showLabel={false}
              buttonSize="w-4 h-4"
            />
          )}
        </div>
      </header>

      <Button
        className={styles.fullButton}
        onClick={handleClick}
        style={{
          backgroundColor: (affiliate && buttonBackgroundColor) || undefined,
          borderColor: (affiliate && buttonBackgroundColor) || undefined,
          color: (affiliate && buttonTextColor) || undefined,
        }}
      >
        {mode === "signup" && !orgId ? "Create company" : "Open dashboard"}
      </Button>
    </AuthShell>
  )
}

export default EmailVerified
