"use client"

import React, { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useAtom } from "jotai"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/arc/tabs/tabs"
import { Switch } from "@/components/arc/switch/switch"
import { Form } from "@/components/ui/form"
import { InputField } from "@/components/Auth/FormFields"
import Login from "@/components/pages/Login"
import Signup from "@/components/pages/Signup"
import ForgotPassword from "@/components/pages/Forgot-password"
import ResetPassword from "@/components/pages/Reset-password"
import InvalidToken from "@/components/pages/InvalidToken"
import EmailVerified from "@/components/pages/Email-verified"
import CheckEmail from "@/components/pages/CheckEmail"
import PendingState from "@/components/ui-custom/PendingState"
import ErrorState from "@/components/ui-custom/ErrorState"
import { DomainHeader } from "@/components/ui-custom/DomainHeader"
import PendingApproval from "@/components/pages/PendingApproval"
import InvalidInvite from "@/components/pages/InvalidInvite"
import AffiliateOnboarding from "@/components/pages/AffiliateOnboarding"
import { registrationSettingsAtom } from "@/store/RegistrationSettingsAtom"
import {
  RegistrationFormValues,
  registrationSchema,
} from "@/lib/schema/registrationSchema"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

interface AuthCustomizationProps {
  setMainTab?: (tab: string) => void
  orgId: string
  domain?: string
  tab: string
  setTab: (tab: string) => void
}

const routeMap: Record<string, string> = {
  login: "/login",
  signup: "/signup",
  "forgot-password": "/forgot-password",
  "reset-password": "/reset-password",
  "invalid-token": "/invalid-token",
  "email-verified": "/email-verified",
  "check-email": "/check-email",
  "splash-loading": "/",
  "splash-error": "/",
  "pending-approval": "/pending-approval",
  "invalid-invite": "/invalid-invite",
  onboarding: "/onboarding",
}

export const AuthCustomization = ({
  setMainTab,
  orgId,
  domain,
  tab,
  setTab,
}: AuthCustomizationProps) => {
  const [errorCycle, setErrorCycle] = useState<"loading" | "error">("error")
  const [regSettings, setRegSettings] = useAtom(registrationSettingsAtom)
  const form = useForm<RegistrationFormValues>({
    resolver: zodResolver(registrationSchema),
    mode: "onChange",
    defaultValues: {
      tosUrl: regSettings.tosUrl || "",
      privacyPolicyUrl: regSettings.privacyPolicyUrl || "",
    },
  })

  const tosUrl = form.watch("tosUrl")
  const privacyUrl = form.watch("privacyPolicyUrl")
  const isValid = form.formState.isValid

  useEffect(() => {
    if (isValid) {
      setRegSettings((prev) => ({
        ...prev,
        tosUrl: tosUrl || "",
        privacyPolicyUrl: privacyUrl || "",
      }))
    }
  }, [tosUrl, privacyUrl, isValid, setRegSettings])

  const handleRetry = () => {
    setErrorCycle("loading")
    setTimeout(() => setErrorCycle("error"), 1500)
  }

  return (
    <section className={orgStyles.card}>
      {domain && <DomainHeader domain={domain} route={routeMap[tab] ?? "/"} />}

      {tab === "signup" && (
        <div className={styles.automationGroup}>
          <h3 className={styles.formSectionTitle}>Legal links (signup page)</h3>
          <Switch
            label="Show terms and privacy checkbox"
            checked={regSettings.showTos}
            onCheckedChange={(val) =>
              setRegSettings({ ...regSettings, showTos: val })
            }
          />
          {regSettings.showTos && (
            <Form {...form}>
              <div className={styles.twoCol}>
                <InputField
                  control={form.control}
                  name="tosUrl"
                  label="Terms of service URL"
                  placeholder="https://yourbrand.com/terms"
                  type="text"
                  affiliate={false}
                />
                <InputField
                  control={form.control}
                  name="privacyPolicyUrl"
                  label="Privacy policy URL"
                  placeholder="https://yourbrand.com/privacy"
                  type="text"
                  affiliate={false}
                />
              </div>
            </Form>
          )}
        </div>
      )}

      {tab === "onboarding" && (
        <div className={styles.automationGroup}>
          <h3 className={styles.formSectionTitle}>Onboarding questions</h3>
          <div className={styles.switchBar}>
            <Switch
              label="Website URL"
              checked={regSettings.askWebsiteUrl}
              onCheckedChange={(val) =>
                setRegSettings({ ...regSettings, askWebsiteUrl: val })
              }
            />
            <Switch
              label="Social handle"
              checked={regSettings.askSocialHandle}
              onCheckedChange={(val) =>
                setRegSettings({ ...regSettings, askSocialHandle: val })
              }
            />
            <Switch
              label="Promotion method"
              checked={regSettings.askPromotionMethod}
              onCheckedChange={(val) =>
                setRegSettings({ ...regSettings, askPromotionMethod: val })
              }
            />
            <Switch
              label="Strategy details"
              checked={regSettings.askPromotionDetails}
              onCheckedChange={(val) =>
                setRegSettings({ ...regSettings, askPromotionDetails: val })
              }
            />
          </div>
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <div className={styles.authTabs}>
          <TabsList>
            <TabsTrigger value="login">Login</TabsTrigger>
            <TabsTrigger value="signup">Signup</TabsTrigger>
            <TabsTrigger value="onboarding">Onboarding</TabsTrigger>
            <TabsTrigger value="forgot-password">Forgot password</TabsTrigger>
            <TabsTrigger value="reset-password">Reset password</TabsTrigger>
            <TabsTrigger value="invalid-token">Invalid token</TabsTrigger>
            <TabsTrigger value="email-verified">Email verified</TabsTrigger>
            <TabsTrigger value="check-email">Check email</TabsTrigger>
            <TabsTrigger value="splash-loading">Splash loading</TabsTrigger>
            <TabsTrigger value="splash-error">Splash error</TabsTrigger>
            <TabsTrigger value="pending-approval">Pending approval</TabsTrigger>
            <TabsTrigger value="invalid-invite">Invalid invite</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="login">
          <Login orgId={orgId} affiliate isPreview setTab={setTab} />
        </TabsContent>
        <TabsContent value="signup">
          <Signup orgId={orgId} affiliate isPreview setTab={setTab} />
        </TabsContent>
        <TabsContent value="onboarding">
          <AffiliateOnboarding orgId={orgId} affiliate isPreview />
        </TabsContent>
        <TabsContent value="forgot-password">
          <ForgotPassword orgId={orgId} affiliate isPreview setTab={setTab} />
        </TabsContent>
        <TabsContent value="reset-password">
          <ResetPassword
            orgId={orgId}
            affiliate
            isPreview
            setTab={setTab}
            userId="1234"
          />
        </TabsContent>
        <TabsContent value="invalid-token">
          <InvalidToken orgId={orgId} affiliate isPreview />
        </TabsContent>
        <TabsContent value="email-verified">
          <EmailVerified
            orgId={orgId}
            affiliate
            isPreview
            setMainTab={setMainTab}
          />
        </TabsContent>
        <TabsContent value="check-email">
          <CheckEmail affiliate isPreview orgId={orgId} />
        </TabsContent>
        <TabsContent value="splash-loading">
          <PendingState affiliate isPreview />
        </TabsContent>
        <TabsContent value="splash-error">
          {errorCycle === "loading" ? (
            <PendingState affiliate message="Retrying..." />
          ) : (
            <ErrorState affiliate isPreview onRetry={handleRetry} />
          )}
        </TabsContent>
        <TabsContent value="pending-approval">
          <PendingApproval orgId={orgId} affiliate isPreview />
        </TabsContent>
        <TabsContent value="invalid-invite">
          <InvalidInvite orgId={orgId} affiliate isPreview />
        </TabsContent>
      </Tabs>
    </section>
  )
}
