"use client"

import React, { useMemo, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useRouter } from "next/navigation"
import {
  BadgeDollarSign,
  Calendar,
  Coins,
  Link2,
  Lock,
  Users,
} from "lucide-react"
import { Form } from "@/components/ui/form"
import { Button } from "@/components/arc/button/button"
import { AuthShell } from "@/components/Auth/AuthShell"
import { InputField } from "@/components/Auth/FormFields"
import { CreateOrganization } from "@/app/(organization)/(auth)/create-company/action"
import { SelectField } from "@/components/ui-custom/SelectFields"
import { LogoUpload } from "@/components/ui-custom/LogoUpload"
import { DomainInputField } from "@/components/ui-custom/DomainInputField"
import { CompanyFormValues, companySchema } from "@/lib/schema/companySchema"
import { useCustomToast } from "@/components/ui-custom/ShowCustomToast"
import { useCachedValidation } from "@/hooks/useCachedValidation"
import { useAppMutation } from "@/hooks/useAppMutation"
import { FormSection } from "@/components/ui-custom/FormSection"
import styles from "@/components/Auth/auth.module.css"

type CreateCompanyProps = {
  mode: "create" | "add"
  embed?: boolean
}

const CreateCompany = ({ mode, embed }: CreateCompanyProps) => {
  const [domainType, setDomainType] = useState<
    "platform" | "custom-main" | "custom-subdomain" | null
  >(null)
  const { showCustomToast } = useCustomToast()
  const createCompanySchema = useMemo(
    () => companySchema(domainType),
    [domainType]
  )

  const form = useForm<CompanyFormValues>({
    resolver: zodResolver(createCompanySchema),
    defaultValues: {
      name: "",
      websiteUrl: "",
      logoUrl: "",
      referralParam: "ref",
      cookieLifetimeValue: 30,
      cookieLifetimeUnit: "day",
      commissionType: "percentage",
      commissionValue: 10,
      commissionDurationValue: 30,
      commissionDurationUnit: "day",
      currency: "USD",
      programType: "open",
      defaultDomain: "",
    },
  })

  const router = useRouter()
  const domainCache = useCachedValidation({
    id: "createCompany-domain",
    affiliate: false,
    showError: (msg) =>
      showCustomToast({
        type: "error",
        title: "Could not create company",
        description: msg,
        affiliate: false,
      }),
    errorMessage: "This domain is already linked to another organization.",
    maxCacheSize: 10,
  })

  const { mutate, isPending } = useAppMutation(CreateOrganization, {
    onSuccess: (res: any) => {
      if (res.ok && res.data?.id) {
        router.push(`/organization/${res.data.id}/dashboard/analytics`)
      } else {
        domainCache.addFailedValue(res.data)
      }
    },
  })

  const onSubmit = (data: CompanyFormValues) => {
    const userInput = data.defaultDomain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split("/")[0]

    const rawAppDomain = process.env.NEXT_PUBLIC_APP_DOMAIN || "refearnapp.com"
    const cleanAppDomain = rawAppDomain
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split("/")[0]

    const finalDomain = userInput.includes(".")
      ? userInput
      : `${userInput}.${cleanAppDomain}`

    if (
      domainCache.shouldSkip(
        finalDomain,
        `Domain name "${finalDomain}" already exists. Choose another one.`
      )
    ) {
      return
    }

    mutate({ ...data, defaultDomain: finalDomain, mode })
  }

  const formContent = (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className={styles.form}>
        <div className={styles.formGrid}>
          <InputField
            control={form.control}
            name="name"
            label="Company name"
            placeholder="Acme Inc"
            type="text"
            affiliate={false}
          />
          <InputField
            control={form.control}
            name="websiteUrl"
            label="Website URL"
            placeholder="example.com"
            type="text"
            affiliate={false}
          />
          <LogoUpload
            value={form.watch("logoUrl") || null}
            onChange={(url) => {
              form.setValue("logoUrl", url || "")
            }}
            affiliate={false}
          />
          <SelectField
            control={form.control}
            name="referralParam"
            label="Referral URL parameter"
            placeholder="Select referral param"
            options={[
              { value: "ref", label: "ref" },
              { value: "via", label: "via" },
              { value: "aff", label: "aff" },
            ]}
            icon={Link2}
            affiliate={false}
          />
        </div>

        <FormSection title="Cookie lifetime settings" borderTop>
          <div className={styles.formGrid}>
            <InputField
              control={form.control}
              name="cookieLifetimeValue"
              label="Cookie lifetime"
              type="number"
              placeholder="30"
              affiliate={false}
            />
            <SelectField
              control={form.control}
              name="cookieLifetimeUnit"
              label="Unit"
              placeholder="Select unit"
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

        <FormSection title="Commission settings" borderTop>
          <div className={styles.formGrid}>
            <SelectField
              control={form.control}
              name="commissionType"
              label="Commission type"
              placeholder="Select type"
              options={[
                { value: "percentage", label: "Percentage" },
                { value: "fixed", label: "Fixed" },
              ]}
              icon={Coins}
              affiliate={false}
            />
            <InputField
              control={form.control}
              name="commissionValue"
              label="Commission value"
              type="number"
              placeholder="10"
              affiliate={false}
            />
          </div>
        </FormSection>

        <FormSection title="Commission duration" borderTop borderBottom>
          <div className={styles.formGrid}>
            <InputField
              control={form.control}
              name="commissionDurationValue"
              label="Duration value"
              type="number"
              placeholder="30"
              affiliate={false}
            />
            <SelectField
              control={form.control}
              name="commissionDurationUnit"
              label="Duration unit"
              placeholder="Select unit"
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

        <div className={styles.fieldWrap}>
          <SelectField
            control={form.control}
            name="currency"
            label="Currency"
            placeholder="Select currency"
            options={[
              { value: "USD", label: "USD" },
              { value: "EUR", label: "EUR" },
              { value: "GBP", label: "GBP" },
              { value: "CAD", label: "CAD" },
              { value: "AUD", label: "AUD" },
            ]}
            icon={BadgeDollarSign}
            affiliate={false}
          />
          <p className={styles.fieldNote}>
            Choose your currency carefully. You can change it in Settings only
            before an affiliate earns a commission or payout.
          </p>
        </div>

        <FormSection title="Program privacy" borderTop>
          <div className={styles.fieldWrap}>
            <SelectField
              control={form.control}
              name="programType"
              label="Registration method"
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
              icon={form.watch("programType") === "open" ? Users : Lock}
              affiliate={false}
            />
            <p className={styles.fieldNote}>
              {form.watch("programType") === "open"
                ? "Your program is visible to everyone."
                : "Your program is private and requires approval or an invite."}
            </p>
          </div>
        </FormSection>

        <DomainInputField
          control={form.control}
          form={form}
          onDomainTypeChange={setDomainType}
          createMode
        />

        <Button type="submit" className={styles.fullButton} loading={isPending}>
          Create company
        </Button>
      </form>
    </Form>
  )

  if (embed) {
    return (
      <div className={styles.embedWrap}>
        <h2 className={styles.embedTitle}>Create your company</h2>
        {formContent}
      </div>
    )
  }

  return (
    <AuthShell affiliate={false} showHeader wide>
      <header className={styles.cardHeader}>
        <h1 className={`${styles.title} ${styles.titleWide}`}>
          Create your company
        </h1>
        <p className={styles.subtitle}>
          Configure your affiliate program settings and domain.
        </p>
      </header>
      {formContent}
    </AuthShell>
  )
}

export default CreateCompany
