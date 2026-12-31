"use client"

import React from "react"
import { UseFormReturn } from "react-hook-form"
import { z } from "zod"
import { useAtomValue } from "jotai"
import { Form } from "@/components/ui/form"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { InputField } from "@/components/Auth/FormFields"
import { InputCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/InputCustomizationOptions"
import { DashboardThemeCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardThemeCustomizationOptions"
import {
  affiliateProfileSchema,
  userProfileSchema,
} from "@/lib/schema/profileSchema"
import {
  dashboardButtonCustomizationAtom,
  dashboardThemeCustomizationAtom,
} from "@/store/DashboardCustomizationAtom"
import type { PayoutProvider } from "@/db/schema"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

type UserProfileFormValues = z.infer<typeof userProfileSchema>
export type AffiliateProfileFormValues = z.infer<typeof affiliateProfileSchema>
export type ProfileFormValues =
  | UserProfileFormValues
  | AffiliateProfileFormValues

interface ProfileContentProps {
  profileForm: UseFormReturn<ProfileFormValues>
  onSubmit: (data: ProfileFormValues) => void
  setShowPasswordModal: React.Dispatch<React.SetStateAction<boolean>>
  setShowEmailDialog: React.Dispatch<React.SetStateAction<boolean>>
  affiliate: boolean
  isPreview?: boolean
  enabledPayoutProviders?: PayoutProvider[]
  accountEmail?: string
  showPasswordSection?: boolean
  data: {
    canChangeEmail?: boolean
    canChangePassword?: boolean
  }
}

export default function ProfileCardContent({
  profileForm,
  onSubmit,
  setShowPasswordModal,
  setShowEmailDialog,
  affiliate,
  isPreview,
  enabledPayoutProviders = ["tremendous"],
  accountEmail,
  showPasswordSection = true,
  data,
}: ProfileContentProps) {
  const affiliateForm =
    profileForm as unknown as UseFormReturn<AffiliateProfileFormValues>
  const { cardHeaderSecondaryTextColor } = useAtomValue(
    dashboardThemeCustomizationAtom
  )
  const { dashboardButtonBackgroundColor, dashboardButtonTextColor } =
    useAtomValue(dashboardButtonCustomizationAtom)

  const showRecommendedBadge = isPreview || enabledPayoutProviders.length > 1
  const customButtonStyle =
    affiliate && (dashboardButtonBackgroundColor || dashboardButtonTextColor)
      ? {
          backgroundColor: dashboardButtonBackgroundColor || undefined,
          borderColor: dashboardButtonBackgroundColor || undefined,
          color: dashboardButtonTextColor || undefined,
        }
      : undefined

  return (
    <Form {...profileForm}>
      <form
        id="profile-form"
        onSubmit={profileForm.handleSubmit(onSubmit)}
        className={styles.settingsForm}
      >
        {isPreview && (
          <div className={styles.previewInputOverlay}>
            <InputCustomizationOptions size="w-6 h-6" />
          </div>
        )}

        <div className={styles.settingsFields}>
          <InputField
            control={profileForm.control}
            name="name"
            label="Name"
            placeholder="Enter your name"
            type="text"
            autoComplete="name"
            profile
            affiliate={affiliate}
          />

          <div className={styles.settingsPayoutField}>
            <InputField
              control={profileForm.control}
              name="email"
              label="Email address"
              placeholder="name@company.com"
              type="email"
              autoComplete="email"
              profile
              affiliate={affiliate}
              disabled
            />
            {(isPreview || data.canChangeEmail) && (
              <div className={styles.settingsInlineAction}>
                <span className={styles.settingsRowHint}>
                  Sign-in links and receipts are sent to this email.
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowEmailDialog(true)}
                  style={customButtonStyle}
                >
                  Change email
                </Button>
              </div>
            )}
          </div>
        </div>

        {affiliate && (
          <div className={styles.settingsPayoutSection}>
            <div className={styles.inlineControl}>
              <h3 className={styles.settingsRowTitle}>Payout details</h3>
              {showRecommendedBadge &&
                enabledPayoutProviders.includes("tremendous") && (
                  <Badge tone="info" size="sm">
                    Tremendous recommended
                  </Badge>
                )}
            </div>

            {(isPreview || enabledPayoutProviders.includes("tremendous")) && (
              <div className={styles.settingsPayoutField}>
                <InputField
                  control={profileForm.control}
                  name="tremendousEmail"
                  label="Tremendous payout email"
                  placeholder="you@example.com"
                  type="email"
                  profile
                  affiliate={affiliate}
                />
                <div className={styles.settingsInlineAction}>
                  <span className={styles.settingsRowHint}>
                    Receive payouts via bank transfer, PayPal, Visa card, gift
                    cards, or wallets.
                  </span>
                  {!affiliateForm.watch("tremendousEmail") && accountEmail && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        affiliateForm.setValue("tremendousEmail", accountEmail, {
                          shouldDirty: true,
                          shouldValidate: true,
                        })
                      }
                    >
                      Use {accountEmail}
                    </Button>
                  )}
                </div>
              </div>
            )}

            {(isPreview || enabledPayoutProviders.includes("paypal")) && (
              <InputField
                control={profileForm.control}
                name="paypalEmail"
                label="PayPal email"
                placeholder="you@example.com"
                type="email"
                profile
                affiliate={affiliate}
              />
            )}
          </div>
        )}

        {showPasswordSection && (isPreview || data.canChangePassword) && (
          <div className={styles.settingsPayoutSection}>
            <div className={styles.settingsInlineAction}>
              <div className={styles.settingsRowText}>
                <div className={styles.inlineControl}>
                  <h3
                    className={styles.settingsRowTitle}
                    style={{
                      color:
                        (affiliate && cardHeaderSecondaryTextColor) ||
                        undefined,
                    }}
                  >
                    Password
                  </h3>
                  {isPreview && (
                    <DashboardThemeCustomizationOptions
                      name="cardHeaderSecondaryTextColor"
                      buttonSize="w-4 h-4"
                    />
                  )}
                </div>
                <p className={styles.settingsRowHint}>
                  Update your password to keep your account secure.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowPasswordModal(true)}
                style={customButtonStyle}
              >
                Change password
              </Button>
            </div>
          </div>
        )}
      </form>
    </Form>
  )
}
