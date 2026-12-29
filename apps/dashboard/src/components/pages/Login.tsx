"use client"

import React, { useState } from "react"
import { ArrowRight } from "lucide-react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { useAtomValue } from "jotai"
import { Form } from "@/components/ui/form"
import { Button } from "@/components/arc/button/button"
import { InputField, CheckboxField } from "@/components/Auth/FormFields"
import { AuthShell } from "@/components/Auth/AuthShell"
import { LoginFormValues, loginSchema } from "@/lib/schema/loginSchema"
import { LoginAffiliateServer } from "@/app/affiliate/[orgId]/(auth)/login/action"
import { LoginServer } from "@/app/(organization)/(auth)/login/action"
import { LoginTeamServer } from "@/app/(organization)/organization/[orgId]/teams/(auth)/login/action"
import { CheckboxCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/CheckboxCustomizationOptions"
import { InputCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/InputCustomizationOptions"
import { ButtonCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/ButtonCustomizationOptions"
import { ThemeCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/ThemeCustomizationOptions"
import { GoogleButtonCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/GoogleButtonCustomizationOptions"
import { InlineNotesEditor } from "@/components/ui-custom/InlineEditor"
import { useCustomToast } from "@/components/ui-custom/ShowCustomToast"
import { LinkButton } from "@/components/ui-custom/LinkButton"
import { GoogleButton } from "@/components/ui-custom/GoogleButton"
import { IsRichTextEmpty } from "@/util/IsRichTextEmpty"
import {
  buttonCustomizationAtom,
  notesCustomizationAtom,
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

const Login = ({
  orgId,
  isPreview = false,
  setTab,
  affiliate,
  isTeam = false,
}: Props) => {
  const { showCustomToast } = useCustomToast()
  const isSelfHosted = process.env.NEXT_PUBLIC_SELF_HOSTED === "true"
  const hideGoogleAuth = isTeam || (isSelfHosted && !affiliate)
  const [previewLoading, setPreviewLoading] = useState(false)
  const { getPath } = useAffiliatePath(orgId)

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      rememberMe: false,
    },
  })

  const { linkTextColor, tertiaryTextColor, googleSeparatorColor } =
    useAtomValue(themeCustomizationAtom)
  const {
    buttonDisabledTextColor,
    buttonBackgroundColor,
    buttonDisabledBackgroundColor,
    buttonTextColor,
  } = useAtomValue(buttonCustomizationAtom)
  const { customNotesLogin } = useAtomValue(notesCustomizationAtom)

  const affiliateMutation = useAppMutation(LoginAffiliateServer, {
    affiliate,
    disableSuccessToast: true,
  })
  const normalMutation = useAppMutation(LoginServer, {
    affiliate,
    disableSuccessToast: true,
  })
  const teamMutation = useAppMutation(LoginTeamServer, {
    affiliate,
    disableSuccessToast: true,
  })

  const isLoading = isPreview
    ? previewLoading
    : isTeam
      ? teamMutation.isPending
      : orgId
        ? affiliateMutation.isPending
        : normalMutation.isPending

  const onSubmit = async (data: LoginFormValues) => {
    if (isPreview) {
      setPreviewLoading(true)
      await new Promise((res) => setTimeout(res, 1500))
      setPreviewLoading(false)

      if (data.password === "incorrect123") {
        showCustomToast({
          type: "error",
          title: "Sign in failed",
          description: "The password you entered is incorrect.",
          affiliate,
        })
      } else {
        showCustomToast({
          type: "success",
          title: "Signed in",
          description: "Welcome back.",
          affiliate,
        })
      }
      return
    }

    if (isTeam && orgId) {
      teamMutation.mutate({ ...data, organizationId: orgId })
    } else if (orgId && affiliate) {
      affiliateMutation.mutate({ ...data, organizationId: orgId })
    } else {
      normalMutation.mutate(data)
    }
  }

  return (
    <AuthShell
      orgId={orgId}
      affiliate={affiliate}
      isPreview={isPreview}
      showHeader
    >
      {isPreview ? (
        <InlineNotesEditor name="customNotesLogin" />
      ) : affiliate && !IsRichTextEmpty(customNotesLogin) ? (
        <div
          className="rich-text-preview"
          dangerouslySetInnerHTML={{ __html: customNotesLogin }}
        />
      ) : (
        <header className={styles.cardHeader}>
          <h1 className={styles.title}>Welcome back</h1>
          <p className={styles.subtitle}>
            Enter your credentials to access your account.
          </p>
        </header>
      )}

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

          <InputField
            control={form.control}
            name="password"
            label="Password"
            placeholder="Enter your password"
            type="password"
            autoComplete="current-password"
            showPasswordToggle
            affiliate={affiliate}
          />

          <div className={styles.rowBetween}>
            <div className={styles.inlineControl}>
              <CheckboxField
                control={form.control}
                name="rememberMe"
                label="Remember me"
                affiliate={affiliate}
              />
              {isPreview && <CheckboxCustomizationOptions size="w-6 h-6" />}
            </div>

            <div className={styles.inlineControl}>
              {isPreview && (
                <ThemeCustomizationOptions
                  name="linkTextColor"
                  showLabel={false}
                  buttonSize="w-4 h-4"
                />
              )}
              <LinkButton
                isPreview={isPreview}
                label="Forgot password"
                tabName="forgot-password"
                href={
                  isTeam && orgId
                    ? `/organization/${orgId}/teams/forgot-password`
                    : affiliate && orgId
                      ? getPath("forgot-password")
                      : "/forgot-password"
                }
                setTab={setTab}
                linkTextColor={affiliate ? linkTextColor : undefined}
              />
            </div>
          </div>

          <Button
            type="submit"
            className={styles.fullButton}
            loading={isLoading}
            style={{
              backgroundColor: isLoading
                ? (affiliate && buttonDisabledBackgroundColor) || undefined
                : (affiliate && buttonBackgroundColor) || undefined,
              borderColor: isLoading
                ? (affiliate && buttonDisabledBackgroundColor) || undefined
                : (affiliate && buttonBackgroundColor) || undefined,
              color: isLoading
                ? (affiliate && buttonDisabledTextColor) || undefined
                : (affiliate && buttonTextColor) || undefined,
            }}
          >
            Sign in
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </Button>
          {isPreview && <ButtonCustomizationOptions size="w-6 h-6" />}
        </form>
      </Form>

      {!hideGoogleAuth && (
        <>
          <div className={styles.divider}>
            <span
              className={styles.dividerLine}
              style={{
                backgroundColor:
                  (affiliate && googleSeparatorColor) || undefined,
              }}
            />
            <span
              className={styles.dividerText}
              style={{
                color: (affiliate && googleSeparatorColor) || undefined,
              }}
            >
              or
            </span>
            <span
              className={styles.dividerLine}
              style={{
                backgroundColor:
                  (affiliate && googleSeparatorColor) || undefined,
              }}
            />
          </div>

          {isPreview && (
            <div className={styles.inlineControl}>
              <ThemeCustomizationOptions
                name="googleSeparatorColor"
                showLabel={false}
                buttonSize="w-4 h-4"
              />
            </div>
          )}

          <div className={styles.fieldWrap}>
            <GoogleButton
              affiliate={affiliate}
              orgId={orgId || ""}
              isPreview={isPreview}
              page="login"
              isTeam={isTeam}
            />
            {isPreview && <GoogleButtonCustomizationOptions size="w-6 h-6" />}
          </div>
        </>
      )}

      {!isTeam && (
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
            <span>Don&apos;t have an account?</span>
            <LinkButton
              isPreview={isPreview}
              label="Sign up"
              tabName="signup"
              href={affiliate && orgId ? getPath("signup") : "/signup"}
              setTab={setTab}
              linkTextColor={affiliate ? linkTextColor : undefined}
            />
          </div>
        </div>
      )}
    </AuthShell>
  )
}

export default Login
