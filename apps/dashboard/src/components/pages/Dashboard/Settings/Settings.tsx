"use client"

import { Card, CardHeader, CardContent, CardTitle } from "@/components/ui/card"
import deepEqual from "fast-deep-equal"
import { useForm } from "react-hook-form"
import { Form } from "@/components/ui/form"
import { zodResolver } from "@hookform/resolvers/zod"
import { MutationData } from "@/lib/types/organization/response"
import {
  BadgeDollarSign,
  Building2,
  Calendar,
  Clock,
  Coins,
  DollarSign,
  Globe,
  Link2,
  Percent,
  History,
  Target,
  Loader2,
  Lock,
  Users,
  FileText,
  Sparkles,
  Wallet,
} from "lucide-react"
import { z } from "zod"

import { updateOrgSettings } from "@/app/(organization)/organization/[orgId]/dashboard/settings/action"
import { orgSettingsSchema } from "@/lib/schema/orgSettingSchema"
import React, { useEffect, useMemo } from "react"
import { InputField, TextareaField } from "@/components/Auth/FormFields"
import { SelectField } from "@/components/ui-custom/SelectFields"
import { LogoUpload } from "@/components/ui-custom/LogoUpload"
import { OrgData } from "@/lib/types/organization/organization"
import { useAppMutation } from "@/hooks/useAppMutation"
import { updateTeamOrgSettings } from "@/app/(organization)/organization/[orgId]/teams/dashboard/settings/action"
import { useVerifyTeamSession } from "@/hooks/useVerifyTeamSession"
import { FormSection } from "@/components/ui-custom/FormSection"
import { Button } from "@/components/ui/button"
import { SwitchField } from "@/components/ui-custom/SwitchField"
import { Checkbox } from "@/components/ui/checkbox"
import type { PayoutProvider } from "@/db/schema"
import { PayoutAutomationSettings } from "@/components/pages/Dashboard/Settings/PayoutAutomationSettings"
import {
  DEFAULT_BRANDED_LINK_PREFIX,
  normalizeBrandedLinkPrefix,
} from "@/lib/constants/brandedLinks"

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
          "day" | "week" | "month" | "year") ?? "day",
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
  const isFormUnchanged = useMemo(() => {
    return deepEqual(currentValues, safeDefaults)
  }, [currentValues, safeDefaults])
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
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-2">
          <div>
            <h1 className="text-3xl font-bold">Organization Settings</h1>
            <p className="text-muted-foreground">
              Manage your affiliate setup and configuration
            </p>
          </div>
        </div>
      </div>

      {/* Settings Form */}
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <div className="fixed top-4 left-0 right-0 z-50 flex justify-end mb-6">
            <div className="bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border rounded-xl p-3 shadow-lg flex items-center gap-4 px-6 min-w-[320px]">
              <div className="flex-1">
                <p className="text-xs font-medium text-muted-foreground">
                  {form.formState.isDirty
                    ? "You have unsaved changes"
                    : "Settings are up to date"}
                </p>
              </div>
              <div className="flex gap-2">
                {form.formState.isDirty && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      form.reset(safeDefaults)
                    }}
                  >
                    Reset
                  </Button>
                )}
                <Button
                  type="submit"
                  size="sm"
                  disabled={mut.isPending || isFormUnchanged}
                  className="min-w-[120px]"
                >
                  {mut.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  ) : (
                    <FileText className="w-4 h-4 mr-2" />
                  )}
                  Save Changes
                </Button>
              </div>
            </div>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Basic Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <InputField
                  control={form.control}
                  name="name"
                  label="Company Name"
                  placeholder="Enter your name"
                  type="text"
                  icon={Building2}
                  affiliate={false}
                />{" "}
                <InputField
                  control={form.control}
                  name="websiteUrl"
                  label="Website URL"
                  placeholder="Enter your Domain"
                  type="text"
                  icon={Globe}
                  affiliate={false}
                />
                <InputField
                  control={form.control}
                  name="supportEmail"
                  label="Support Email"
                  placeholder="support@company.com"
                  type="email"
                  icon={Globe}
                  affiliate={false}
                />
                <SelectField
                  control={form.control}
                  name="attributionModel"
                  label="attribution model"
                  placeholder="attribution model"
                  options={[
                    { value: "FIRST_CLICK", label: "first_click" },
                    { value: "LAST_CLICK", label: "last_click" },
                  ]}
                  icon={
                    form.watch("attributionModel") === "FIRST_CLICK"
                      ? Target
                      : History
                  }
                  affiliate={false}
                />
                <SelectField
                  control={form.control}
                  name="referralParam"
                  label="Referral Parameter"
                  placeholder="Referral Parameter"
                  options={[
                    { value: "ref", label: "ref" },
                    { value: "via", label: "via" },
                    { value: "aff", label: "aff" },
                  ]}
                  icon={Link2}
                  affiliate={false}
                />
              </div>
              <div className="w-full">
                <TextareaField
                  control={form.control}
                  name="description"
                  label="Description"
                  placeholder="Enter your company description"
                  rows={5}
                  affiliate={false}
                />
              </div>
              <div className="flex justify-start">
                <LogoUpload
                  value={form.watch("openGraphUrl") || null}
                  onChange={(url) => form.setValue("openGraphUrl", url || "")}
                  affiliate={false}
                  orgId={orgData.id}
                  orgName={orgData.name}
                  field="openGraphUrl"
                  uploadId="Org-OpenGraph-Image"
                  className="w-[200px] h-[105px] rounded-md"
                  sharp={true}
                  uploadButtonLabel="OpenGraph Image"
                  dialogTitle="Uploading OG Image"
                  dialogDescription="Converting & optimizing your image… Please wait."
                />
              </div>
              <div className="flex justify-start">
                <LogoUpload
                  value={form.watch("logoUrl") || null}
                  onChange={(url) => form.setValue("logoUrl", url || "")}
                  affiliate={false}
                  orgId={orgData.id}
                  orgName={orgData.name}
                />
              </div>
            </CardContent>
          </Card>

          {/* Branded Referral Links */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Link2 className="h-5 w-5 text-primary" />
                Branded Referral Links
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <SwitchField
                control={form.control}
                name="brandedLinksEnabled"
                label="Enable Branded Short Links"
                description="Share clean links on your affiliate portal domain instead of raw ?ref= query strings. Direct query links keep working automatically."
              />

              {form.watch("brandedLinksEnabled") && (
                <div className="space-y-3 max-w-md">
                  <InputField
                    control={form.control}
                    name="brandedLinkPrefix"
                    label="Link Prefix"
                    placeholder="go"
                    type="text"
                    icon={Link2}
                    affiliate={false}
                  />
                  <div className="rounded-md border bg-muted/40 p-3 text-xs space-y-1">
                    <p className="font-medium text-foreground">Live preview</p>
                    <p className="font-mono break-all text-muted-foreground">
                      https://{primaryDomain || "your-portal-domain.com"}/
                      {normalizeBrandedLinkPrefix(
                        form.watch("brandedLinkPrefix") || ""
                      ) || DEFAULT_BRANDED_LINK_PREFIX}
                      /john
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Redirects (302) to{" "}
                      <span className="font-mono">
                        https://
                        {(form.watch("websiteUrl") || "example.com").replace(
                          /^https?:\/\//i,
                          ""
                        )}
                        ?{form.watch("referralParam") || "ref"}=john
                      </span>
                    </p>
                  </div>
                </div>
              )}

              {orgData.brandedLinkPreviousPrefixes?.length > 0 && (
                <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-1.5 pt-1">
                  <span>Previous prefixes still redirecting:</span>
                  {orgData.brandedLinkPreviousPrefixes.map((p) => (
                    <span
                      key={p}
                      className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px]"
                    >
                      /{p}/
                    </span>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Tracking and Commission Card */}
          <Card>
            <CardHeader>
              <CardTitle>Tracking and Commission</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormSection title="Cookie Lifetime Settings" borderTop>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <InputField
                    control={form.control}
                    name="cookieLifetimeValue"
                    label="Cookie Lifetime"
                    placeholder="Cookie Lifetime"
                    type="number"
                    icon={Clock}
                    affiliate={false}
                  />
                  <SelectField
                    control={form.control}
                    name="cookieLifetimeUnit"
                    label="Cookie Lifetime Unit"
                    placeholder="Cookie Lifetime Unit"
                    options={[
                      { value: "day", label: "Day" },
                      { value: "week", label: "Week" },
                      { value: "month", label: "Month" },
                      { value: "year", label: "Year" },
                    ]}
                    icon={Calendar}
                    affiliate={false}
                  />
                </div>
              </FormSection>
              <FormSection title="Commission Settings" borderTop>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <SelectField
                    control={form.control}
                    name="commissionType"
                    label="Commission Type"
                    placeholder="Commission Type"
                    options={[
                      { value: "PERCENTAGE", label: "Percentage" },
                      { value: "FLAT_FEE", label: "Flat Fee" },
                    ]}
                    icon={Coins}
                    affiliate={false}
                  />
                  <InputField
                    control={form.control}
                    name="commissionValue"
                    label="Commission Value"
                    placeholder="Commission Value"
                    type="number"
                    icon={
                      form.watch("commissionType") === "PERCENTAGE"
                        ? Percent
                        : BadgeDollarSign
                    }
                    affiliate={false}
                  />
                  <div className="space-y-1">
                    <InputField
                      control={form.control}
                      name="holdPeriodDays"
                      label="Hold Period (Days)"
                      placeholder="45"
                      type="number"
                      icon={Clock}
                      affiliate={false}
                    />
                    <p className="text-xs text-muted-foreground">
                      Cooldown before new commissions become eligible for payout
                      (applies to future invoices).
                    </p>
                  </div>
                  <div className="space-y-1">
                    <InputField
                      control={form.control}
                      name="minimumPayoutThreshold"
                      label={`Min Payout Threshold (${form.watch("currency")})`}
                      placeholder="0"
                      type="number"
                      icon={DollarSign}
                      affiliate={false}
                    />
                    <p className="text-xs text-muted-foreground">
                      Affiliates below this eligible unpaid amount are excluded
                      from payout CSV exports.
                    </p>
                  </div>
                </div>
              </FormSection>
              <FormSection title="Commission Duration" borderTop borderBottom>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <InputField
                    control={form.control}
                    name="commissionDurationValue"
                    label="Commission Duration"
                    placeholder="Commission Duration"
                    type="number"
                    icon={Calendar}
                    affiliate={false}
                  />
                  <SelectField
                    control={form.control}
                    name="commissionDurationUnit"
                    label="Duration Unit"
                    placeholder="Duration Unit"
                    options={[
                      { value: "day", label: "Day" },
                      { value: "week", label: "Week" },
                      { value: "month", label: "Month" },
                      { value: "year", label: "Year" },
                    ]}
                    icon={Calendar}
                    affiliate={false}
                  />
                </div>
              </FormSection>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <SelectField
                    control={form.control}
                    name="currency"
                    label="Currency"
                    placeholder="Currency"
                    options={[
                      { value: "USD", label: "USD" },
                      { value: "EUR", label: "EUR" },
                      { value: "GBP", label: "GBP" },
                      { value: "CAD", label: "CAD" },
                      { value: "AUD", label: "AUD" },
                    ]}
                    icon={BadgeDollarSign}
                    disabled={currencyLocked}
                    affiliate={false}
                  />
                  {currencyLocked ? (
                    <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                      <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>
                        Currency is locked because an affiliate has already
                        earned a commission or payout. This keeps historical
                        totals and invoices consistent.
                      </span>
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Choose your final currency carefully. Once an affiliate
                      earns a commission or payout, it can no longer be changed.
                    </p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wallet className="h-5 w-5 text-primary" />
                Payout Providers
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Choose which payout methods affiliates can connect in their
                profile. You can enable more than one.
              </p>

              <div className="space-y-3">
                {(
                  [
                    {
                      id: "tremendous" as const,
                      title: "Tremendous",
                      badge: "Recommended",
                      description:
                        "Global rewards across 200+ countries (prepaid Visa, gift cards, PayPal, Venmo, bank transfers, local wallets & stablecoins). Email-only setup—no bank details stored.",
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
                    <label
                      key={provider.id}
                      className="flex items-start gap-3 rounded-lg border p-4 cursor-pointer hover:bg-muted/30 transition-colors"
                    >
                      <Checkbox
                        checked={isChecked}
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
                            // Enforce at least one provider enabled
                            if (current.length <= 1) return
                            form.setValue(
                              "enabledPayoutProviders",
                              current.filter((p) => p !== provider.id),
                              { shouldDirty: true, shouldValidate: true }
                            )
                          }
                        }}
                        className="mt-0.5"
                      />
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm">
                            {provider.title}
                          </span>
                          {"badge" in provider && provider.badge && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              {provider.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {provider.description}
                        </p>
                      </div>
                    </label>
                  )
                })}
              </div>

              {(form.watch("enabledPayoutProviders") ?? []).includes(
                "tremendous"
              ) && (
                <FormSection title="Tremendous Fee Handling" borderTop>
                  <div className="max-w-md space-y-2">
                    <SelectField
                      control={form.control}
                      name="tremendousFeeMode"
                      label="Who covers cash payout fees?"
                      options={[
                        {
                          value: "sender_pays",
                          label:
                            "Organization pays (4%–5% added in Tremendous)",
                        },
                        {
                          value: "recipient_pays",
                          label:
                            "Affiliate pays (6%, capped at $25 USD / €20 / £20)",
                        },
                        {
                          value: "split_50_50",
                          label: "Split 50/50 (gross up half the capped fee)",
                        },
                      ]}
                      icon={BadgeDollarSign}
                      affiliate={false}
                    />
                    <p className="text-xs text-muted-foreground">
                      Gift cards and prepaid Visa cards are fee-free. For{" "}
                      <strong>Split 50/50</strong>, set your Tremendous campaign
                      to <strong>Pass fees to recipients</strong> (6% capped at
                      $25 USD / €20 EUR / £20 GBP / $35 CAD & AUD)—RefearnApp
                      adds half the expected fee to each exported CSV amount.
                    </p>
                  </div>
                </FormSection>
              )}
              {!isTeam && (
                <p className="text-xs text-muted-foreground pt-1">
                  These checkboxes only affect which payout methods affiliates
                  can select. Connect API keys in Integrations and manage
                  auto-payout toggles in{" "}
                  <a
                    href="#payout-automation"
                    className="text-primary underline underline-offset-4"
                  >
                    Payout Automation
                  </a>{" "}
                  below.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Program Access */}
          <Card>
            <CardHeader>
              <CardTitle>Program Access</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormSection title="Join Policy" borderTop>
                {/* Changed to a vertical flex container with spacing */}
                <div className="flex flex-col gap-2 max-w-md">
                  <SelectField
                    control={form.control}
                    name="programType"
                    label="Registration Method"
                    options={[
                      { value: "open", label: "Open — Anyone can join" },
                      {
                        value: "invite_only",
                        label: "Invite Only — Manual link only",
                      },
                      {
                        value: "application",
                        label: "Application — Approval required",
                      },
                    ]}
                    icon={form.watch("programType") === "open" ? Users : Lock}
                    affiliate={false}
                  />
                  {/* The text now naturally sits below the input */}
                  <p className="text-xs text-muted-foreground italic px-1">
                    {form.watch("programType") === "open"
                      ? "Program is visible to all potential affiliates."
                      : "Program is private. Affiliates need a specific invite or approval."}
                  </p>
                </div>
              </FormSection>
            </CardContent>
          </Card>

          {/*White-labeling*/}
          <Card className="overflow-hidden border-primary/20">
            <CardHeader className="bg-primary/5 py-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-primary" />
                <CardTitle className="text-lg">
                  Branding & White-labeling
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-6">
              <SwitchField
                control={form.control}
                name="showBranding"
                label="Show 'Powered by RefearnApp'"
                description="Display a small, professional link on your affiliate authentication pages. Keeping this enabled helps support the platform!"
                disabled={plan !== "ULTIMATE"}
                premiumBadge="Ultimate Feature"
              />
            </CardContent>
          </Card>
        </form>
      </Form>
      {!isTeam && <PayoutAutomationSettings orgId={orgData.id} />}
    </div>
  )
}
