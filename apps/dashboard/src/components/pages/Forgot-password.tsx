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
  ForgotPasswordFormValues,
  forgotPasswordSchema,
} from "@/lib/schema/forgotPasswordSchema"
import { ForgotPasswordServer } from "@/app/(organization)/(auth)/forgot-password/action"
import { ForgotPasswordAffiliateServer } from "@/app/affiliate/[orgId]/(auth)/forgot-password/action"
import { ForgotPasswordTeamServer } from "@/app/(organization)/organization/[orgId]/teams/(auth)/forgot-password/action"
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
  orgId?: string
  isPreview?: boolean
  setTab?: (tab: string) => void
  affiliate: boolean
  isTeam?: boolean
}

const ForgotPassword = ({
  orgId,
  isPreview = false,
  setTab,
  affiliate,
  isTeam = false,
}: Props) => {
  const form = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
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

  const organizationMutation = useAppMutation(ForgotPasswordServer, {
    affiliate,
  })
  const affiliateMutation = useAppMutation(ForgotPasswordAffiliateServer, {
    affiliate,
  })
  const teamMutation = useAppMutation(ForgotPasswordTeamServer, { affiliate })

  const onSubmit = async (data: ForgotPasswordFormValues) => {
    if (isPreview) {
      setPending(true)
      await new Promise((res) => setTimeout(res, 1500))
      setPending(false)

      if (data.email === "notfound@gmail.com") {
        showCustomToast({
          type: "error",
          title: "Email not found",
          description: "We could not find an account with this email.",
          affiliate,
        })
      } else {
        showCustomToast({
          type: "success",
          title: "Reset link sent",
          description: "If the email exists, a reset link has been sent.",
          affiliate,
        })
      }
      return
    }

    if (isTeam && orgId) {
      teamMutation.mutate({ email: data.email, organizationId: orgId })
    } else if (orgId && affiliate) {
      affiliateMutation.mutate({ email: data.email, organizationId: orgId })
    } else {
      organizationMutation.mutate({ email: data.email })
    }
  }

  const isSubmitting =
    pending ||
    (affiliate
      ? affiliateMutation.isPending
      : isTeam
        ? teamMutation.isPending
        : organizationMutation.isPending)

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
            Forgot password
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
            Enter your email to receive a password reset link.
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
            name="email"
            label="Email"
            placeholder="name@company.com"
            type="email"
            autoComplete="email"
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
            Send reset link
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

export default ForgotPassword
