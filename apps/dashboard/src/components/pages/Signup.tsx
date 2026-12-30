"use client"

import React, { useEffect, useRef, useState } from "react"
import { ArrowRight } from "lucide-react"
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile"
import { isTurnstileHost } from "@/util/turnstileHost"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useAtomValue } from "jotai"
import { Form } from "@/components/ui/form"
import { Button } from "@/components/arc/button/button"
import { CheckboxField, InputField } from "@/components/Auth/FormFields"
import { AuthShell } from "@/components/Auth/AuthShell"
import { SignUpFormValues, signUpSchema } from "@/lib/schema/signupSchema"
import { SignupAffiliateServer } from "@/app/affiliate/[orgId]/(auth)/signup/action"
import { SignupServer } from "@/app/(organization)/(auth)/signup/action"
import { SignupTeamServer } from "@/app/(organization)/organization/[orgId]/teams/(auth)/signup/action"
import { SignupAppSumoServer } from "@/app/(organization)/(auth)/appsumo-signup/action"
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
import { registrationSettingsAtom } from "@/store/RegistrationSettingsAtom"
import { useAffiliatePath } from "@/hooks/useUrl"
import { useCachedValidation } from "@/hooks/useCachedValidation"
import { useAppMutation } from "@/hooks/useAppMutation"
import styles from "@/components/Auth/auth.module.css"

type Props = {
  orgId?: string
  isPreview?: boolean
  setTab?: (tab: string) => void
  affiliate: boolean
  isTeam?: boolean
  inviteToken?: string
  appsumoKey?: string
}

const Signup = ({
  orgId,
  isPreview = false,
  setTab,
  affiliate,
  isTeam = false,
  inviteToken,
  appsumoKey,
}: Props) => {
  const [previewLoading, setPreviewLoading] = useState(false)
  const [txnId, setTxnId] = useState<string | null>(null)
  const [polarCheckoutId, setPolarCheckoutId] = useState<string | null>(null)
  const [urlAppSumoKey, setUrlAppSumoKey] = useState<string | null>(null)
  const [isSupportedHost, setIsSupportedHost] = useState(false)

  const isSelfHosted = process.env.NEXT_PUBLIC_SELF_HOSTED === "true"
  const hideGoogleAuth = isTeam || (isSelfHosted && !affiliate)
  const { customNotesSignup } = useAtomValue(notesCustomizationAtom)
  const activeAppSumoKey = appsumoKey || urlAppSumoKey

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search)
    setTxnId(urlParams.get("txn"))
    setPolarCheckoutId(urlParams.get("checkout_id"))
    setUrlAppSumoKey(urlParams.get("key"))
    setIsSupportedHost(isTurnstileHost(window.location.hostname))
  }, [])

  const form = useForm<SignUpFormValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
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
  const regSettings = useAtomValue(registrationSettingsAtom)
  const { showCustomToast } = useCustomToast()
  const { getPath } = useAffiliatePath(orgId)

  const emailCache = useCachedValidation({
    id: "signup-email",
    orgId,
    affiliate,
    showError: (msg) =>
      showCustomToast({
        type: "error",
        title: "Sign up failed",
        description: msg,
        affiliate,
      }),
    errorMessage: affiliate
      ? "This email is already registered with credentials under this organization."
      : "This email is already registered.",
    maxCacheSize: 10,
  })

  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  const turnstileRef = useRef<TurnstileInstance | null>(null)
  const [turnstileToken, setTurnstileToken] = useState("")

  const showTurnstile =
    !isPreview &&
    !appsumoKey &&
    Boolean(turnstileSiteKey) &&
    (!affiliate || isSupportedHost)

  const resetTurnstile = () => {
    turnstileRef.current?.reset()
    setTurnstileToken("")
  }

  const affiliateMutation = useAppMutation(SignupAffiliateServer, {
    affiliate,
    disableSuccessToast: true,
    onSuccess: (res: any) => {
      if (!res.ok) {
        if (res.data) emailCache.addFailedValue(res.data)
        resetTurnstile()
      }
    },
  })
  const appsumoMutation = useAppMutation(SignupAppSumoServer, {
    affiliate: false,
    disableSuccessToast: true,
    onSuccess: (res: any) => {
      if (!res.ok) {
        emailCache.addFailedValue(res.data)
      }
    },
  })
  const teamMutation = useAppMutation(SignupTeamServer, {
    affiliate,
    disableSuccessToast: true,
    onSuccess: (res: any) => {
      if (!res.ok) {
        if (res.data) emailCache.addFailedValue(res.data)
        resetTurnstile()
      }
    },
  })
  const normalMutation = useAppMutation(SignupServer, {
    affiliate,
    disableSuccessToast: true,
    onSuccess: (res: any) => {
      if (!res.ok) {
        if (res.data) emailCache.addFailedValue(res.data)
        resetTurnstile()
      }
    },
  })

  const isLoading = isPreview
    ? previewLoading
    : isTeam
      ? teamMutation.isPending
      : orgId
        ? affiliateMutation.isPending
        : appsumoKey
          ? appsumoMutation.isPending
          : normalMutation.isPending

  const isTosRequired = !!(
    regSettings.showTos &&
    regSettings.tosUrl &&
    regSettings.privacyPolicyUrl
  )
  const hasAcceptedTos = form.watch("acceptTos")
  const isBlockedByTos = isTosRequired && !hasAcceptedTos
  const isBlockedByTurnstile = showTurnstile && !turnstileToken

  const onSubmit = async (data: SignUpFormValues) => {
    if (isBlockedByTos) return
    if (isPreview) {
      setPreviewLoading(true)
      await new Promise((res) => setTimeout(res, 1500))
      setPreviewLoading(false)

      if (data.email === "already@used.com") {
        showCustomToast({
          type: "error",
          title: "Sign up failed",
          description: "This email is already registered.",
          affiliate,
        })
      } else {
        showCustomToast({
          type: "success",
          title: "Account created",
          description: "Your account is ready.",
          affiliate,
        })
      }
      return
    }

    if (isBlockedByTurnstile) {
      showCustomToast({
        type: "error",
        title: "Verification required",
        description: "Please complete the security check before signing up.",
        affiliate,
      })
      return
    }

    const email = data.email.trim().toLowerCase()
    if (emailCache.shouldSkip(email)) return

    if (isTeam && orgId) {
      teamMutation.mutate({ ...data, organizationId: orgId, turnstileToken })
    } else if (orgId && affiliate) {
      affiliateMutation.mutate({
        ...data,
        organizationId: orgId,
        inviteToken,
        ...(showTurnstile ? { turnstileToken } : {}),
      })
    } else if (appsumoKey) {
      appsumoMutation.mutate({
        name: data.name,
        email: data.email,
        password: data.password,
        appsumoKey,
      })
    } else {
      normalMutation.mutate({
        ...data,
        transactionId: txnId ?? undefined,
        polarCheckoutId: polarCheckoutId ?? undefined,
        turnstileToken,
      })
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
        <InlineNotesEditor name="customNotesSignup" />
      ) : affiliate && !IsRichTextEmpty(customNotesSignup) ? (
        <div
          className="rich-text-preview"
          dangerouslySetInnerHTML={{ __html: customNotesSignup }}
        />
      ) : (
        <header className={styles.cardHeader}>
          <h1 className={styles.title}>Create an account</h1>
          <p className={styles.subtitle}>
            Enter your details to join the program.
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
            name="name"
            label="Full name"
            placeholder="Jane Doe"
            type="text"
            autoComplete="name"
            affiliate={affiliate}
          />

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
            placeholder="Create a password"
            type="password"
            autoComplete="new-password"
            showPasswordToggle
            affiliate={affiliate}
          />

          <InputField
            control={form.control}
            name="confirmPassword"
            label="Confirm password"
            placeholder="Re-enter your password"
            type="password"
            autoComplete="new-password"
            showPasswordToggle
            affiliate={affiliate}
          />

          {isTosRequired && (
            <div className={styles.tosBlock}>
              <CheckboxField
                control={form.control}
                name="acceptTos"
                affiliate={affiliate}
                label="I agree to the legal terms"
              />
              <p
                className={styles.tosHint}
                style={{ color: (affiliate && tertiaryTextColor) || undefined }}
              >
                Read our{" "}
                <a
                  href={regSettings.tosUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.inlineLink}
                  style={{ color: (affiliate && linkTextColor) || undefined }}
                >
                  Terms of Service
                </a>{" "}
                and{" "}
                <a
                  href={regSettings.privacyPolicyUrl || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.inlineLink}
                  style={{ color: (affiliate && linkTextColor) || undefined }}
                >
                  Privacy Policy
                </a>
                .
              </p>
            </div>
          )}

          {showTurnstile && (
            <div className={styles.turnstileWrap}>
              <Turnstile
                ref={turnstileRef}
                siteKey={turnstileSiteKey!}
                onSuccess={(token) => setTurnstileToken(token)}
                onExpire={() => setTurnstileToken("")}
                onError={() => setTurnstileToken("")}
                options={{ theme: "auto" }}
              />
            </div>
          )}

          <Button
            type="submit"
            className={styles.fullButton}
            loading={isLoading}
            disabled={isBlockedByTos || isBlockedByTurnstile}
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
            Create account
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
              page="signup"
              isTeam={isTeam}
              disabled={isBlockedByTos}
              appsumoKey={activeAppSumoKey || undefined}
            />
            {isPreview && <GoogleButtonCustomizationOptions size="w-6 h-6" />}
          </div>
        </>
      )}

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
          <span>Already have an account?</span>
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

export default Signup
