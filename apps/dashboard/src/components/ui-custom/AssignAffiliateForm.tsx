"use client"

import React, { useEffect, useState, useMemo } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import deepEqual from "fast-deep-equal"
import { Calendar, Clock, DollarSign, Percent } from "lucide-react"
import { Form } from "@/components/ui/form"
import { Button } from "@/components/arc/button/button"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { SelectField } from "@/components/ui-custom/SelectFields"
import { InputField } from "@/components/Auth/FormFields"
import { api } from "@/lib/apiClient"
import { useAppQuery } from "@/hooks/useAppQuery"
import { CurrentAffiliateCard } from "@/components/ui-custom/CurrentAffiliateCard"
import { useQueryClient } from "@tanstack/react-query"
import { useAppMutation } from "@/hooks/useAppMutation"
import {
  unlinkAffiliateAction,
  updatePromotionAssignmentAction,
} from "@/app/(organization)/organization/[orgId]/dashboard/coupons/action"
import {
  unlinkTeamAffiliateAction,
  updateTeamPromotionAssignmentAction,
} from "@/app/(organization)/organization/[orgId]/teams/dashboard/coupons/action"
import styles from "./ui-chunk2.module.css"

const assignSchema = z.object({
  affiliateId: z.string().min(1, "Select an affiliate"),
  commissionType: z.enum(["PERCENTAGE", "FLAT_FEE"]),
  commissionValue: z.string().min(1, "Enter a commission value"),
  durationValue: z.string().min(1, "Enter a duration"),
  durationUnit: z.enum(["day", "week", "month", "year"]),
})

type AssignFormValues = z.infer<typeof assignSchema>

export function AssignAffiliateForm({
  orgId,
  isTeam,
  codeId,
  settings,
  settingsLoading,
  initialAffiliate,
  onClose,
}: {
  orgId: string
  isTeam: boolean
  codeId: string
  settings: any
  settingsLoading: boolean
  initialAffiliate?: { id?: string; name?: string; email?: string }
  onClose?: () => void
}) {
  const [offset, setOffset] = useState(1)
  const [activeAffiliate, setActiveAffiliate] = useState(initialAffiliate)
  const [options, setOptions] = useState<{ value: string; label: string }[]>([])
  const queryClient = useQueryClient()

  const memoizedDefaults = useMemo(() => {
    if (!settings) return null
    const round = (val: any) => Math.round(Number(val) * 100) / 100
    return {
      affiliateId: settings.affiliateId || "",
      commissionType: settings.commissionType as "PERCENTAGE" | "FLAT_FEE",
      commissionValue: String(round(settings.commissionValue)),
      durationValue: String(settings.commissionDurationValue),
      durationUnit: settings.commissionDurationUnit as
        | "day"
        | "week"
        | "month"
        | "year",
    }
  }, [settings])

  const form = useForm<AssignFormValues>({
    resolver: zodResolver(assignSchema),
    defaultValues: {
      affiliateId: settings?.affiliateId || "",
      commissionType: settings?.commissionType || "PERCENTAGE",
      commissionValue: String(settings?.commissionValue ?? "20"),
      durationValue: String(settings?.commissionDurationValue ?? "12"),
      durationUnit: settings?.commissionDurationUnit || "month",
    },
  })

  useEffect(() => {
    if (memoizedDefaults) {
      form.reset(memoizedDefaults)
    }
  }, [memoizedDefaults, form])

  const currentValues = form.watch()

  const isFormUnchanged = useMemo(() => {
    if (!memoizedDefaults) return true
    const normalizedCurrent = {
      ...currentValues,
      commissionValue: Number(currentValues.commissionValue),
      durationValue: Number(currentValues.durationValue),
    }
    const normalizedDefaults = {
      ...memoizedDefaults,
      commissionValue: Number(memoizedDefaults.commissionValue),
      durationValue: Number(memoizedDefaults.durationValue),
    }
    return deepEqual(normalizedCurrent, normalizedDefaults)
  }, [currentValues, memoizedDefaults])

  const { mutate: handleUnlink, isPending: unlinking } = useAppMutation<
    any,
    void
  >(
    () => {
      const action = isTeam ? unlinkTeamAffiliateAction : unlinkAffiliateAction
      return action(orgId, codeId)
    },
    {
      onSuccess: (res) => {
        if (res.ok) {
          queryClient.invalidateQueries({
            queryKey: [isTeam ? "team-coupons" : "org-coupons"],
          })
          queryClient.invalidateQueries({
            queryKey: ["promo-settings", orgId, codeId],
          })
          form.setValue("affiliateId", "")
        }
      },
    }
  )

  const watchedAffiliateId = form.watch("affiliateId")
  useEffect(() => {
    if (!watchedAffiliateId) {
      setActiveAffiliate(undefined)
      return
    }
    if (watchedAffiliateId === settings?.affiliateId) {
      setActiveAffiliate(initialAffiliate)
      return
    }
    const selected = options.find((opt) => opt.value === watchedAffiliateId)
    if (selected) {
      const [name, rawEmail] = selected.label.split(" (")
      const email = rawEmail?.replace(")", "")
      setActiveAffiliate({ id: watchedAffiliateId, name, email })
    }
  }, [watchedAffiliateId, options, initialAffiliate, settings?.affiliateId])

  const { mutate: updateAssignment, isPending: isSaving } = useAppMutation(
    (data: AssignFormValues) => {
      const action = isTeam
        ? updateTeamPromotionAssignmentAction
        : updatePromotionAssignmentAction
      return action(orgId, codeId, data)
    },
    {
      onSuccess: (res) => {
        if (res.ok) {
          queryClient.invalidateQueries({
            queryKey: [isTeam ? "team-coupons" : "org-coupons"],
          })
          queryClient.invalidateQueries({
            queryKey: ["promo-settings", orgId, codeId],
          })
          onClose?.()
        }
      },
    }
  )

  const { data, isPending } = useAppQuery(
    ["affiliate-lookup", orgId, offset, isTeam],
    (id) =>
      api.organization.affiliateLookup([
        id,
        { offset, context: isTeam ? "team" : "admin" },
      ]),
    [orgId] as const,
    { enabled: !!orgId }
  )

  useEffect(() => {
    if (data?.rows) {
      const formatted = data.rows.map((a: any) => ({
        value: a.id,
        label: `${a.name} (${a.email})`,
      }))
      setOptions((prev) => (offset === 1 ? formatted : [...prev, ...formatted]))
    }
  }, [data, offset])

  const currencyCode = settings?.currency || "USD"

  if (settingsLoading) {
    return <Skeleton lines={5} label="Loading coupon settings" />
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((values) => updateAssignment(values))}
        className={styles.formStack}
      >
        <CurrentAffiliateCard
          affiliate={activeAffiliate}
          onUnlink={() => handleUnlink()}
          isPending={unlinking}
        />

        <SelectField
          control={form.control}
          name="affiliateId"
          label="Assign to affiliate"
          options={options}
          hasNext={data?.hasNext}
          showDefault={false}
          onLoadMore={(e) => {
            e.preventDefault()
            setOffset((p) => p + 1)
          }}
          isLoading={isPending}
          affiliate={false}
          placeholder="Select an affiliate"
        />

        <div className={styles.twoCol}>
          <SelectField
            control={form.control}
            name="commissionType"
            label="Commission type"
            affiliate={false}
            icon={
              currentValues.commissionType === "PERCENTAGE"
                ? Percent
                : DollarSign
            }
            options={[
              { value: "PERCENTAGE", label: "Percentage (%)" },
              { value: "FLAT_FEE", label: `Flat fee (${currencyCode})` },
            ]}
          />
          <InputField
            control={form.control}
            name="commissionValue"
            label={`Commission value (${currentValues.commissionType === "PERCENTAGE" ? "%" : currencyCode})`}
            placeholder="20"
            type="number"
            affiliate={false}
          />
        </div>

        <div className={styles.subPanel}>
          <h4 className={styles.subPanelTitle}>
            <Clock size={15} strokeWidth={1.75} aria-hidden="true" />
            Commission duration
          </h4>
          <div className={styles.twoCol}>
            <InputField
              control={form.control}
              name="durationValue"
              label="Pay affiliate for"
              placeholder="12"
              type="number"
              affiliate={false}
              icon={Calendar}
            />
            <SelectField
              control={form.control}
              name="durationUnit"
              label="Unit"
              affiliate={false}
              options={[
                { value: "day", label: "Days" },
                { value: "week", label: "Weeks" },
                { value: "month", label: "Months" },
                { value: "year", label: "Years" },
              ]}
            />
          </div>
        </div>

        <div className={styles.formFooter}>
          {onClose && (
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          )}
          <Button
            type="submit"
            loading={isSaving}
            disabled={isFormUnchanged}
          >
            {isSaving ? "Saving" : "Save assignment"}
          </Button>
        </div>
      </form>
    </Form>
  )
}
