"use client"

import React, { useState } from "react"
import { useForm } from "react-hook-form"
import { Form } from "@/components/ui/form"
import { AppDialog } from "@/components/ui-custom/AppDialog"
import { TextareaField } from "@/components/Auth/FormFields"
import { MultiAssetUpload } from "@/components/ui-custom/MultiAssetUpload"
import { MultiAffiliateSelector } from "@/components/ui-custom/MultiAffiliateSelector"
import { useAppMutation } from "@/hooks/useAppMutation"
import { broadcastTeamAffiliateUpdate } from "@/app/(organization)/organization/[orgId]/teams/dashboard/affiliates/action"
import { broadcastAffiliateUpdate } from "@/app/(organization)/organization/[orgId]/dashboard/affiliates/action"
import styles from "./ui-chunk1.module.css"

type Props = {
  open: boolean
  onOpenChange: (o: boolean) => void
  orgId: string
  isTeam?: boolean
}

export function AffiliateUpdateDialog({
  open,
  onOpenChange,
  orgId,
  isTeam = false,
}: Props) {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [imageUrls, setImageUrls] = useState<string[]>([])

  const form = useForm({ defaultValues: { message: "" } })

  const broadcastAction = isTeam
    ? broadcastTeamAffiliateUpdate
    : broadcastAffiliateUpdate

  const mutation = useAppMutation(broadcastAction, {
    onSuccess: (res) => {
      if (res.ok) {
        onOpenChange(false)
        form.reset()
        setSelectedIds([])
        setImageUrls([])
      }
    },
  })

  const onSubmit = (data: { message: string }) => {
    mutation.mutate({
      orgId,
      message: data.message,
      imageUrls,
      affiliateIds: selectedIds,
    })
  }

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Send affiliate update"
      description="Share announcements and marketing assets with your partners."
      confirmText="Send update"
      confirmLoading={mutation.isPending}
      onConfirm={form.handleSubmit(onSubmit)}
      affiliate={false}
      maxWidth={560}
    >
      <Form {...form}>
        <div className={styles.scrollStack}>
          <div className={styles.dialogSection}>
            <label className={styles.sectionLabel}>Recipients</label>
            <p className={styles.sectionHint}>
              Leave empty to send to all active affiliates.
            </p>
            <MultiAffiliateSelector
              orgId={orgId}
              isTeam={isTeam}
              selectedIds={selectedIds}
              onSelectionChange={setSelectedIds}
            />
          </div>

          <div className={styles.dialogSection}>
            <TextareaField
              control={form.control}
              name="message"
              label="Message"
              placeholder="Write your update here"
              rows={4}
              affiliate={false}
            />
          </div>

          <div className={styles.dialogSection}>
            <label className={styles.sectionLabel}>Marketing assets</label>
            <p className={styles.sectionHint}>
              Attached images are included in the email.
            </p>
            <MultiAssetUpload
              uploadId="affiliate-broadcast"
              onImagesChange={setImageUrls}
            />
          </div>
        </div>
      </Form>
    </AppDialog>
  )
}
