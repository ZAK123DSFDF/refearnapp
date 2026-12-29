"use client"

import React, { useState } from "react"
import { ArrowRight } from "lucide-react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useAtomValue } from "jotai"
import { Form } from "@/components/ui/form"
import { Button } from "@/components/arc/button/button"
import { InputField } from "@/components/Auth/FormFields"
import { AuthShell } from "@/components/Auth/AuthShell"
import {
  ResetPasswordFormValues,
  passwordSchema,
} from "@/lib/schema/passwordSchema"
import { resetOrganizationPasswordServer } from "@/app/(organization)/(auth)/reset-password/action"
import { resetAffiliatePasswordServer } from "@/app/affiliate/[orgId]/(auth)/reset-password/action"
import { resetTeamPasswordServer } from "@/app/(organization)/organization/[orgId]/teams/(auth)/reset-password/action"
import { InputCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/InputCustomizationOptions"
import { ThemeCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/ThemeCustomizationOptions"
import { ButtonCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/ButtonCustomizationOptions"
import { useCustomToast } from "@/components/ui-custom/ShowCustomToast"
import { LinkButton } from "@/components/ui-custom/LinkButton"
import {
  buttonCustomizationAtom,
  themeCustomizationAtom,
} from "@/store/AuthCustomizationAtom"
import { useAffiliatePath } from "@/hooks/useUrl"
import { useAppMutation } from "@/hooks/useAppMutation"
import styles from "@/components/Auth/auth.module.css"

type Props = {
  userId: string
  orgId?: string
  isPreview?: boolean
  setTab?: (tab: string) => void
  affiliate: boolean
  isTeam?: boolean
}

const ResetPassword = ({
  userId,
  orgId,
  isPreview = false,
  setTab,
  affiliate,
  isTeam = false,
}: Props) => {
  const form = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  })

  const [pending, setPending] = useState(false)
  const { getPath } = useAffiliatePath(orgId)
  const { showCustomToast } = useCustomToast()
  const {
    linkTextColor,
    tertiaryTextColor,
    primaryCustomization,
    secondaryCustomization,
  } = useAtomValue(themeCustomizationAtom)
  const {
    buttonDisabledTextColor,
    buttonBackgroundColor,
    buttonDisabledBackgroundColor,
    buttonTextColor,
  } = useAtomValue(buttonCustomizationAtom)

  const affiliateMutation = useAppMutation(resetAffiliatePasswordServer, {
    affiliate,
    disableSuccessToast: true,
  })
  const normalMutation = useAppMutation(resetOrganizationPasswordServer, {
    affiliate,
    disableSuccessToast: true,
  })
  const teamMutation = useAppMutation(resetTeamPasswordServer, {
    affiliate,
    disableSuccessToast: true,
  })

  const onSubmit = async (data: ResetPasswordFormValues) => {
    if (isPreview) {
      setPending(true)
      await new Promise((res) => setTimeout(res, 1500))
      setPending(false)

      if (data.password === "notcorrect123") {
        showCustomToast({
          type: "error",
          title: "Could not update password",
          description: "Please try again.",
          affiliate,
        })
      } else {
        showCustomToast({
          type: "success",
          title: "Password updated",
          description: "Your password has been changed.",
          affiliate,
        })
      }
      return
    }

    if (isTeam && orgId) {
      teamMutation.mutate({ teamId: userId, orgId, password: data.password })
    } else if (orgId && affiliate) {
      affiliateMutation.mutate({
        affiliateId: userId,
        orgId,
        password: data.password,
      })
    } else {
      normalMutation.mutate({ userId, password: data.password })
    }
  }

  const isSubmitting =
    pending ||
    (affiliate
      ? affiliateMutation.isPending
      : isTeam
        ? teamMutation.isPending
        : normalMutation.isPending)

  return (
    <AuthShell
      orgId={orgId}
      affiliate={affiliate}
      isPreview={isPreview}
      showHeader
      noHeaderRedirect
    >
      <header className={styles.cardHeader}>
        <div className={styles.titleRow}>
          <h1
            className={styles.title}
            style={{
              color: (affiliate && primaryCustomization) || undefined,
            }}
          >
            Reset password
          </h1>
          {isPreview && (
            <ThemeCustomizationOptions
              name="primaryCustomization"
              showLabel={false}
              buttonSize="w-4 h-4"
            />
          )}
        </div>
        <div className={styles.titleRow}>
          <p
            className={styles.subtitle}
            style={{
              color: (affiliate && secondaryCustomization) || undefined,
            }}
          >
            Enter a new password for your account.
          </p>
          {isPreview && (
            <ThemeCustomizationOptions
              name="secondaryCustomization"
              showLabel={false}
              buttonSize="w-4 h-4"
            />
          )}
        </div>
      </header>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className={styles.form}>
          {isPreview && (
            <div className={styles.previewTopRight}>
              <InputCustomizationOptions size="w-6 h-6" />
            </div>
          )}

          <InputField
            control={form.control}
            name="password"
            label="New password"
            placeholder="Enter a new password"
            type="password"
            autoComplete="new-password"
            showPasswordToggle
            affiliate={affiliate}
          />

          <InputField
            control={form.control}
            name="confirmPassword"
            label="Confirm new password"
            placeholder="Re-enter your new password"
            type="password"
            autoComplete="new-password"
            showPasswordToggle
            affiliate={affiliate}
          />

          <Button
            type="submit"
            className={styles.fullButton}
            loading={isSubmitting}
            style={{
              backgroundColor: isSubmitting
                ? (affiliate && buttonDisabledBackgroundColor) || undefined
                : (affiliate && buttonBackgroundColor) || undefined,
              borderColor: isSubmitting
                ? (affiliate && buttonDisabledBackgroundColor) || undefined
                : (affiliate && buttonBackgroundColor) || undefined,
              color: isSubmitting
                ? (affiliate && buttonDisabledTextColor) || undefined
                : (affiliate && buttonTextColor) || undefined,
            }}
          >
            Update password
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </Button>
          {isPreview && <ButtonCustomizationOptions size="w-6 h-6" />}
        </form>
      </Form>

      <div
        className={styles.footer}
        style={{ color: (affiliate && tertiaryTextColor) || undefined }}
      >
        <div className={styles.footerLine}>
          {isPreview && (
            <ThemeCustomizationOptions
              name="tertiaryTextColor"
              showLabel={false}
              buttonSize="w-4 h-4"
            />
          )}
          <span>Remember your password?</span>
          {isPreview && (
            <ThemeCustomizationOptions
              name="linkTextColor"
              showLabel={false}
              buttonSize="w-4 h-4"
            />
          )}
          <LinkButton
            isPreview={isPreview}
            label="Sign in"
            tabName="login"
            href={
              isTeam && orgId
                ? `/organization/${orgId}/teams/login`
                : affiliate && orgId
                  ? getPath("login")
                  : "/login"
            }
            setTab={setTab}
            linkTextColor={affiliate ? linkTextColor : undefined}
          />
        </div>
      </div>
    </AuthShell>
  )
}

export default ResetPassword
