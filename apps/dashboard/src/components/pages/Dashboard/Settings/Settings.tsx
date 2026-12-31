"use client"

import React, { useEffect, useMemo, useRef, useState } from "react"
import deepEqual from "fast-deep-equal"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Lock } from "lucide-react"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { Checkbox } from "@/components/arc/checkbox/checkbox"
import { Form } from "@/components/ui/form"
import { InputField, TextareaField } from "@/components/Auth/FormFields"
import { SelectField } from "@/components/ui-custom/SelectFields"
import { LogoUpload } from "@/components/ui-custom/LogoUpload"
import { FormSection } from "@/components/ui-custom/FormSection"
import { SwitchField } from "@/components/ui-custom/SwitchField"
import { PayoutAutomationSettings } from "@/components/pages/Dashboard/Settings/PayoutAutomationSettings"
import { updateOrgSettings } from "@/app/(organization)/organization/[orgId]/dashboard/settings/action"
import { updateTeamOrgSettings } from "@/app/(organization)/organization/[orgId]/teams/dashboard/settings/action"
import { orgSettingsSchema } from "@/lib/schema/orgSettingSchema"
import { MutationData } from "@/lib/types/organization/response"
import { OrgData } from "@/lib/types/organization/organization"
import { useAppMutation } from "@/hooks/useAppMutation"
import { useVerifyTeamSession } from "@/hooks/useVerifyTeamSession"
import type { PayoutProvider } from "@/db/schema"
import {
  DEFAULT_BRANDED_LINK_PREFIX,
  normalizeBrandedLinkPrefix,
} from "@/lib/constants/brandedLinks"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

type OrgFormData = z.infer<typeof orgSettingsSchema>
type Props = {
  orgData: OrgData
  plan: string
  isTeam?: boolean
  currencyLocked?: boolean
  primaryDomain?: string | null
}

export default function Settings({
  orgData,
  plan,
  isTeam = false,
  currencyLocked = false,
  primaryDomain = null,
}: Props) {
  useVerifyTeamSession(orgData.id, isTeam)

  const safeDefaults: OrgFormData = useMemo(
    () => ({
      id: orgData?.id ?? "",
      name: orgData?.name ?? "",
      websiteUrl: orgData?.websiteUrl ?? "",
      logoUrl: orgData?.logoUrl ?? null,
      description: orgData?.description ?? "",
      openGraphUrl: orgData?.openGraphUrl ?? "",
      referralParam: (orgData?.referralParam as "ref" | "via" | "aff") ?? "ref",
      brandedLinksEnabled: orgData?.brandedLinksEnabled ?? false,
      brandedLinkPrefix:
        orgData?.brandedLinkPrefix ?? DEFAULT_BRANDED_LINK_PREFIX,
      cookieLifetimeValue: String(orgData?.cookieLifetimeValue ?? "30"),
      cookieLifetimeUnit:
        (orgData?.cookieLifetimeUnit as "day" | "week" | "month" | "year") ??
        "day",
      commissionType:
        (orgData?.commissionType?.toUpperCase() as "PERCENTAGE" | "FLAT_FEE") ??
        "PERCENTAGE",
      commissionValue: String(Number(orgData.commissionValue ?? 0)),
      commissionDurationValue: String(orgData?.commissionDurationValue ?? "30"),
      commissionDurationUnit:
        (orgData?.commissionDurationUnit as
          | "day"
          | "week"
          | "month"
          | "year") ?? "day",
      currency:
        (orgData?.currency as "USD" | "EUR" | "GBP" | "CAD" | "AUD") ?? "USD",
      supportEmail: orgData?.supportEmail ?? "",
      attributionModel:
        (orgData?.attributionModel as "FIRST_CLICK" | "LAST_CLICK") ??
        "LAST_CLICK",
      isPrivate: orgData?.isPrivate ?? false,
      programType:
        (orgData?.programType as "open" | "invite_only" | "application") ??
        "open",
      minimumPayoutThreshold: String(
        Number(orgData?.minimumPayoutThreshold ?? 0)
      ),
      holdPeriodDays: String(orgData?.holdPeriodDays ?? 45),
      showBranding: orgData?.showBranding ?? true,
      enabledPayoutProviders:
        orgData?.enabledPayoutProviders &&
        orgData.enabledPayoutProviders.length > 0
          ? orgData.enabledPayoutProviders
          : ["tremendous"],
      tremendousFeeMode: orgData?.tremendousFeeMode ?? "sender_pays",
    }),
    [orgData]
  )

  const form = useForm<OrgFormData>({
    resolver: zodResolver(orgSettingsSchema),
    defaultValues: safeDefaults,
  })

  const saveBarRef = useRef<HTMLDivElement>(null)
  const [isStuck, setIsStuck] = useState(false)

  useEffect(() => {
    const update = () => {
      const bar = saveBarRef.current
      if (!bar) return
      const stickyTop = parseFloat(getComputedStyle(bar).top) || 0
      setIsStuck(bar.getBoundingClientRect().top <= stickyTop + 1)
    }
    update()
    window.addEventListener("scroll", update, { passive: true, capture: true })
    return () => window.removeEventListener("scroll", update, { capture: true })
  }, [])

  useEffect(() => {
    const subscription = form.watch((value, { name }) => {
      if (name === "programType") {
        form.setValue("isPrivate", value.programType !== "open")
      }
    })
    return () => subscription.unsubscribe()
  }, [form])

  const currentValues = form.watch()
  const updateFn = isTeam ? updateTeamOrgSettings : updateOrgSettings

  const mut = useAppMutation<MutationData, Partial<OrgData> & { id: string }>(
    async (data) => updateFn(data),
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) {
          form.reset(form.getValues())
        }
      },
    }
  )

  const isFormUnchanged = useMemo(
    () => deepEqual(currentValues, safeDefaults),
    [currentValues, safeDefaults]
  )

  const onSubmit = (data: OrgFormData) => {
    const changed = (Object.keys(data) as (keyof OrgFormData)[]).reduce(
      (acc, key) => {
        if (!deepEqual(data[key], safeDefaults[key])) {
          acc[key] = data[key] as any
        }
        return acc
      },
      {} as Partial<OrgData>
    )
    if (Object.keys(changed).length === 0) return
    mut.mutate({ id: data.id, ...changed })
  }

  return (
    <div className={orgStyles.pageStack}>
      <header className={orgStyles.headerRow}>
        <div className={orgStyles.headerCopy}>
          <h1 className={orgStyles.pageTitle}>Organization settings</h1>
          <p className={orgStyles.pageSubtitle}>
            Manage your affiliate program rules, commissions, and branding.
          </p>
        </div>
      </header>

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className={orgStyles.pageStack}
        >
          <div
            ref={saveBarRef}
            data-stuck={isStuck}
            className={styles.stickySaveBar}
            role="status"
            aria-live="polite"
          >
            <p className={styles.stickySaveStatus}>
              {isFormUnchanged
                ? "All changes saved"
                : "You have unsaved changes"}
            </p>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              {!isFormUnchanged && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => form.reset(safeDefaults)}
                >
                  Reset
                </Button>
              )}
              <Button
                type="submit"
                size="sm"
                loading={mut.isPending}
                disabled={isFormUnchanged}
              >
                {mut.isPending ? "Saving" : "Save changes"}
              </Button>
            </div>
          </div>

          <section className={orgStyles.card}>
            <div className={orgStyles.cardHeaderCopy}>
              <h2 className={orgStyles.cardTitle}>Basic information</h2>
              <p className={orgStyles.cardMeta}>
                Displayed on your affiliate signup and portal pages.
              </p>
            </div>

            <div className={styles.twoCol}>
              <InputField
                control={form.control}
                name="name"
                label="Company name"
                placeholder="Enter your company name"
                type="text"
                affiliate={false}
              />
              <InputField
                control={form.control}
                name="websiteUrl"
                label="Website URL"
                placeholder="https://example.com"
                type="text"
                affiliate={false}
              />
              <InputField
                control={form.control}
                name="supportEmail"
                label="Support email"
                placeholder="support@company.com"
                type="email"
                affiliate={false}
              />
              <SelectField
                control={form.control}
                name="attributionModel"
                label="Attribution model"
                placeholder="Select attribution model"
                options={[
                  { value: "FIRST_CLICK", label: "First click" },
                  { value: "LAST_CLICK", label: "Last click" },
                ]}
                affiliate={false}
              />
              <SelectField
                control={form.control}
                name="referralParam"
                label="Referral parameter"
                placeholder="Select parameter"
                options={[
                  { value: "ref", label: "ref" },
                  { value: "via", label: "via" },
                  { value: "aff", label: "aff" },
                ]}
                affiliate={false}
              />
            </div>

            <TextareaField
              control={form.control}
              name="description"
              label="Description"
              placeholder="Describe your affiliate program"
              rows={4}
              affiliate={false}
            />

            <div className={styles.uploadStack}>
              <LogoUpload
                value={form.watch("logoUrl") || null}
                onChange={(url) => form.setValue("logoUrl", url || "")}
                affiliate={false}
                orgId={orgData.id}
                orgName={orgData.name}
              />
              <LogoUpload
                value={form.watch("openGraphUrl") || null}
                onChange={(url) => form.setValue("openGraphUrl", url || "")}
                affiliate={false}
                orgId={orgData.id}
                orgName={orgData.name}
                field="openGraphUrl"
                uploadId="Org-OpenGraph-Image"
                sharp={true}
                uploadButtonLabel="OpenGraph image"
                dialogTitle="Uploading OG image"
                dialogDescription="Converting and optimizing your image."
              />
            </div>
          </section>

          <section className={orgStyles.card}>
            <h2 className={orgStyles.cardTitle}>Branded referral links</h2>

            <SwitchField
              control={form.control}
              name="brandedLinksEnabled"
              label="Enable branded short links"
              description="Share clean links on your portal domain instead of raw ?ref= query strings. Direct query links continue working."
            />

            {form.watch("brandedLinksEnabled") && (
              <div style={{ display: "grid", gap: 12, maxWidth: 460 }}>
                <InputField
                  control={form.control}
                  name="brandedLinkPrefix"
                  label="Link prefix"
                  placeholder="go"
                  type="text"
                  affiliate={false}
                />
                <div className={styles.previewBox}>
                  <span className={styles.formSectionTitle}>Live preview</span>
                  <span className={styles.monoText}>
                    https://{primaryDomain || "your-portal-domain.com"}/
                    {normalizeBrandedLinkPrefix(
                      form.watch("brandedLinkPrefix") || ""
                    ) || DEFAULT_BRANDED_LINK_PREFIX}
                    /john
                  </span>
                  <span className={styles.formSectionDesc}>
                    Redirects (302) to https://
                    {(form.watch("websiteUrl") || "example.com").replace(
                      /^https?:\/\//i,
                      ""
                    )}
                    ?{form.watch("referralParam") || "ref"}=john
                  </span>
                </div>
              </div>
            )}

            {orgData.brandedLinkPreviousPrefixes?.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                <span className={styles.formSectionDesc}>
                  Previous prefixes still redirecting:
                </span>
                {orgData.brandedLinkPreviousPrefixes.map((p) => (
                  <Badge key={p} variant="outline" tone="neutral" size="sm">
                    /{p}/
                  </Badge>
                ))}
              </div>
            )}
          </section>

          <section className={orgStyles.card}>
            <h2 className={orgStyles.cardTitle}>Tracking and commission</h2>

            <FormSection title="Cookie lifetime" borderTop>
              <div className={styles.twoCol}>
                <InputField
                  control={form.control}
                  name="cookieLifetimeValue"
                  label="Cookie lifetime"
                  placeholder="30"
                  type="number"
                  affiliate={false}
                />
                <SelectField
                  control={form.control}
                  name="cookieLifetimeUnit"
                  label="Lifetime unit"
                  options={[
                    { value: "day", label: "Day" },
                    { value: "week", label: "Week" },
                    { value: "month", label: "Month" },
                    { value: "year", label: "Year" },
                  ]}
                  affiliate={false}
                />
              </div>
            </FormSection>

            <FormSection title="Commission rules" borderTop>
              <div className={styles.twoCol}>
                <SelectField
                  control={form.control}
                  name="commissionType"
                  label="Commission type"
                  options={[
                    { value: "PERCENTAGE", label: "Percentage" },
                    { value: "FLAT_FEE", label: "Flat fee" },
                  ]}
                  affiliate={false}
                />
                <InputField
                  control={form.control}
                  name="commissionValue"
                  label="Commission value"
                  placeholder="20"
                  type="number"
                  affiliate={false}
                />
                <div style={{ display: "grid", gap: 4 }}>
                  <InputField
                    control={form.control}
                    name="holdPeriodDays"
                    label="Hold period (days)"
                    placeholder="45"
                    type="number"
                    affiliate={false}
                  />
                  <p className={styles.formSectionDesc}>
                    Cooldown before new commissions become eligible for payout.
                  </p>
                </div>
                <div style={{ display: "grid", gap: 4 }}>
                  <InputField
                    control={form.control}
                    name="minimumPayoutThreshold"
                    label={`Minimum payout threshold (${form.watch("currency")})`}
                    placeholder="0"
                    type="number"
                    affiliate={false}
                  />
                  <p className={styles.formSectionDesc}>
                    Affiliates below this unpaid amount are excluded from payout
                    exports.
                  </p>
                </div>
              </div>
            </FormSection>

            <FormSection title="Commission duration" borderTop borderBottom>
              <div className={styles.twoCol}>
                <InputField
                  control={form.control}
                  name="commissionDurationValue"
                  label="Commission duration"
                  placeholder="12"
                  type="number"
                  affiliate={false}
                />
                <SelectField
                  control={form.control}
                  name="commissionDurationUnit"
                  label="Duration unit"
                  options={[
                    { value: "day", label: "Day" },
                    { value: "week", label: "Week" },
                    { value: "month", label: "Month" },
                    { value: "year", label: "Year" },
                  ]}
                  affiliate={false}
                />
              </div>
            </FormSection>

            <div style={{ maxWidth: 360, display: "grid", gap: 6 }}>
              <SelectField
                control={form.control}
                name="currency"
                label="Currency"
                options={[
                  { value: "USD", label: "USD" },
                  { value: "EUR", label: "EUR" },
                  { value: "GBP", label: "GBP" },
                  { value: "CAD", label: "CAD" },
                  { value: "AUD", label: "AUD" },
                ]}
                disabled={currencyLocked}
                affiliate={false}
              />
              <p className={styles.formSectionDesc} style={{ display: "inline-flex", gap: 6 }}>
                {currencyLocked && (
                  <Lock size={14} strokeWidth={1.75} style={{ flex: "none" }} aria-hidden="true" />
                )}
                <span>
                  {currencyLocked
                    ? "Currency is locked because an affiliate has already earned a commission or payout."
                    : "Choose carefully. Currency locks once the first commission or payout is recorded."}
                </span>
              </p>
            </div>
          </section>

          <section className={orgStyles.card}>
            <div className={orgStyles.cardHeaderCopy}>
              <h2 className={orgStyles.cardTitle}>Payout providers</h2>
              <p className={orgStyles.cardMeta}>
                Choose which payout methods affiliates can connect in their
                profile.
              </p>
            </div>

            <div style={{ display: "grid", gap: 12 }}>
              {(
                [
                  {
                    id: "tremendous" as const,
                    title: "Tremendous",
                    badge: "Recommended",
                    description:
                      "Global rewards across 200+ countries (prepaid Visa, gift cards, PayPal, Venmo, bank transfers, local wallets, and stablecoins). Email-only setup.",
                  },
                  {
                    id: "paypal" as const,
                    title: "PayPal Mass Payout",
                    description:
                      "Send automated payouts via the PayPal Payouts API, or export a PayPal Mass Pay CSV and upload it back to reconcile.",
                  },
                ] as const
              ).map((provider) => {
                const selected: PayoutProvider[] = form.watch(
                  "enabledPayoutProviders"
                ) ?? ["tremendous"]
                const isChecked = selected.includes(provider.id)

                return (
                  <div
                    key={provider.id}
                    className={`${styles.providerCard} ${isChecked ? styles.providerCardActive : ""}`}
                  >
                    <Checkbox
                      checked={isChecked}
                      label={provider.title}
                      description={provider.description}
                      onCheckedChange={(checked) => {
                        const current: PayoutProvider[] = form.getValues(
                          "enabledPayoutProviders"
                        ) ?? ["tremendous"]
                        if (checked) {
                          form.setValue(
                            "enabledPayoutProviders",
                            Array.from(new Set([...current, provider.id])),
                            { shouldDirty: true, shouldValidate: true }
                          )
                        } else {
                          if (current.length <= 1) return
                          form.setValue(
                            "enabledPayoutProviders",
                            current.filter((p) => p !== provider.id),
                            { shouldDirty: true, shouldValidate: true }
                          )
                        }
                      }}
                    />
                    {"badge" in provider && provider.badge && (
                      <Badge tone="info" size="sm">
                        {provider.badge}
                      </Badge>
                    )}
                  </div>
                )
              })}
            </div>

            {(form.watch("enabledPayoutProviders") ?? []).includes(
              "tremendous"
            ) && (
              <FormSection title="Tremendous fee handling" borderTop>
                <div style={{ maxWidth: 460, display: "grid", gap: 8 }}>
                  <SelectField
                    control={form.control}
                    name="tremendousFeeMode"
                    label="Who covers cash payout fees?"
                    options={[
                      {
                        value: "sender_pays",
                        label: "Organization pays (4% to 5% added in Tremendous)",
                      },
                      {
                        value: "recipient_pays",
                        label:
                          "Affiliate pays (6%, capped at $25 USD, €20, or £20)",
                      },
                      {
                        value: "split_50_50",
                        label: "Split 50/50 (gross up half the capped fee)",
                      },
                    ]}
                    affiliate={false}
                  />
                  <p className={styles.formSectionDesc}>
                    Gift cards and prepaid Visa cards are fee-free. For split
                    50/50, set your Tremendous campaign to pass fees to
                    recipients. RefearnApp adds half the expected fee to each
                    payout amount.
                  </p>
                </div>
              </FormSection>
            )}

            {!isTeam && (
              <p className={styles.formSectionDesc}>
                Manage API keys in Integrations and auto-payout toggles in{" "}
                <a href="#payout-automation" className={styles.inlineLink}>
                  Payout automation
                </a>{" "}
                below.
              </p>
            )}
          </section>

          <section className={orgStyles.card}>
            <h2 className={orgStyles.cardTitle}>Program access</h2>
            <div style={{ maxWidth: 420, display: "grid", gap: 6 }}>
              <SelectField
                control={form.control}
                name="programType"
                label="Join policy"
                options={[
                  { value: "open", label: "Open: anyone can join" },
                  {
                    value: "invite_only",
                    label: "Invite only: manual link required",
                  },
                  {
                    value: "application",
                    label: "Application: approval required",
                  },
                ]}
                affiliate={false}
              />
              <p className={styles.formSectionDesc}>
                {form.watch("programType") === "open"
                  ? "Program is visible to all potential affiliates."
                  : "Program is private. Affiliates need an invite or approval."}
              </p>
            </div>
          </section>

          <section className={orgStyles.card}>
            <h2 className={orgStyles.cardTitle}>Branding and white-labeling</h2>
            <SwitchField
              control={form.control}
              name="showBranding"
              label="Show Powered by RefearnApp"
              description="Display a subtle attribution link on your affiliate auth pages."
              disabled={plan !== "ULTIMATE"}
              premiumBadge="Ultimate feature"
            />
          </section>
        </form>
      </Form>

      {!isTeam && <PayoutAutomationSettings orgId={orgData.id} />}
    </div>
  )
}
