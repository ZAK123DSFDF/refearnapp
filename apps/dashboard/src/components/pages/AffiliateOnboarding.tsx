"use client"

import React, { useState } from "react"
import { ArrowRight, Megaphone } from "lucide-react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useAtomValue } from "jotai"
import { useQueryClient } from "@tanstack/react-query"
import { z } from "zod"
import { Form } from "@/components/ui/form"
import { Button } from "@/components/arc/button/button"
import { InputField, TextareaField } from "@/components/Auth/FormFields"
import { AuthShell } from "@/components/Auth/AuthShell"
import {
  buttonCustomizationAtom,
  notesCustomizationAtom,
} from "@/store/AuthCustomizationAtom"
import { registrationSettingsAtom } from "@/store/RegistrationSettingsAtom"
import { InputCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/InputCustomizationOptions"
import { ButtonCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/ButtonCustomizationOptions"
import { InlineNotesEditor } from "@/components/ui-custom/InlineEditor"
import { IsRichTextEmpty } from "@/util/IsRichTextEmpty"
import { PROMOTION_METHODS } from "@/lib/constants"
import { useAppMutation } from "@/hooks/useAppMutation"
import { completeAffiliateOnboardingAction } from "@/app/affiliate/[orgId]/(auth)/onboarding/action"
import { MultiSelectField } from "@/components/ui-custom/MultiSelectField"
import styles from "@/components/Auth/auth.module.css"

const onboardingSchema = z.object({
  websiteUrl: z.string().url("Invalid URL").optional().or(z.literal("")),
  promotionMethod: z
    .array(z.string())
    .min(1, "Select at least one method")
    .default([]),
  promotionDetails: z.string().optional(),
  socialHandle: z.string().optional(),
})

type OnboardingValues = z.infer<typeof onboardingSchema>

type Props = {
  orgId: string
  affiliate: boolean
  isPreview?: boolean
}

const AffiliateOnboarding = ({
  orgId,
  affiliate,
  isPreview = false,
}: Props) => {
  const [previewLoading, setPreviewLoading] = useState(false)
  const regSettings = useAtomValue(registrationSettingsAtom)
  const queryClient = useQueryClient()

  const mutation = useAppMutation(
    async (values: OnboardingValues) => {
      return completeAffiliateOnboardingAction(orgId, values)
    },
    {
      affiliate: true,
      enableRedirect: true,
      onSuccess: () => {
        queryClient
          .invalidateQueries({
            queryKey: ["verify-affiliate-session", orgId],
          })
          .then(() => console.log("invalidated"))
      },
    }
  )

  const {
    buttonDisabledTextColor,
    buttonBackgroundColor,
    buttonDisabledBackgroundColor,
    buttonTextColor,
  } = useAtomValue(buttonCustomizationAtom)
  const { customNotesOnboarding } = useAtomValue(notesCustomizationAtom)

  const form = useForm<OnboardingValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      websiteUrl: "",
      promotionMethod: [],
      promotionDetails: "",
      socialHandle: "",
    },
  })

  const promotionOptions = PROMOTION_METHODS.map((m) => ({
    value: m,
    label: m
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" "),
  }))

  const isLoading = isPreview ? previewLoading : mutation.isPending

  const onSubmit = async (data: OnboardingValues) => {
    if (isPreview) {
      setPreviewLoading(true)
      await new Promise((res) => setTimeout(res, 1500))
      setPreviewLoading(false)
      console.log("Preview Submit:", data)
      return
    }
    mutation.mutate(data)
  }

  return (
    <AuthShell
      orgId={orgId}
      affiliate={affiliate}
      isPreview={isPreview}
      showHeader
    >
      {isPreview ? (
        <InlineNotesEditor name="customNotesOnboarding" />
      ) : affiliate && !IsRichTextEmpty(customNotesOnboarding) ? (
        <div
          className="rich-text-preview"
          dangerouslySetInnerHTML={{ __html: customNotesOnboarding }}
        />
      ) : (
        <header className={styles.cardHeader}>
          <h1 className={styles.title}>Complete application</h1>
          <p className={styles.subtitle}>
            Finalize your profile to get started.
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

          {regSettings.askWebsiteUrl && (
            <InputField
              control={form.control}
              name="websiteUrl"
              label="Website URL"
              type="text"
              placeholder="https://yourwebsite.com"
              affiliate={affiliate}
            />
          )}

          {regSettings.askSocialHandle && (
            <InputField
              control={form.control}
              name="socialHandle"
              label="Social handle"
              type="text"
              placeholder="@username"
              affiliate={affiliate}
            />
          )}

          {regSettings.askPromotionMethod && (
            <MultiSelectField
              control={form.control}
              name="promotionMethod"
              label="Promotion methods"
              options={promotionOptions}
              icon={Megaphone}
              affiliate={affiliate}
            />
          )}

          {regSettings.askPromotionDetails && (
            <TextareaField
              control={form.control}
              name="promotionDetails"
              label="Strategy details"
              placeholder="Tell us how you plan to promote us..."
              affiliate={affiliate}
              rows={3}
            />
          )}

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
            Finish application
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </Button>
          {isPreview && <ButtonCustomizationOptions size="w-6 h-6" />}
        </form>
      </Form>
    </AuthShell>
  )
}

export default AffiliateOnboarding
