"use client"

import { useRef, useState } from "react"
import { useAtomValue } from "jotai"
import { Button } from "@/components/arc/button/button"
import {
  deleteOrganizationLogo,
  updateOrganizationLogo,
} from "@/app/(organization)/(auth)/create-company/action"
import { FileUploadRef } from "@/components/ui-custom/FileUploadRef"
import { uploadsAtom } from "@/store/UploadAtom"
import { AppDialog } from "@/components/ui-custom/AppDialog"
import { SingleUploadProgress } from "@/components/ui-custom/SingleUploadProgress"
import { AppResponse, useAppMutation } from "@/hooks/useAppMutation"
import styles from "./ui-chunk3.module.css"

type LogoUploadProps = {
  value: string | null
  onChange: (url: string | null) => void
  affiliate: boolean
  orgId?: string
  orgName?: string
  mode?: "default" | "avatar"
  field?: "logoUrl" | "openGraphUrl"
  className?: string
  uploadId?: string
  sharp?: boolean
  uploadButtonLabel?: string
  dialogTitle?: string
  dialogDescription?: string
}

export function LogoUpload({
  value,
  onChange,
  affiliate,
  orgId,
  orgName,
  mode = "default",
  field = "logoUrl",
  className,
  uploadId = "company-logo",
  sharp = false,
  uploadButtonLabel,
  dialogTitle = "Uploading Logo",
  dialogDescription = "Please wait while your logo is uploading…",
}: LogoUploadProps) {
  const fileUploadRef = useRef<FileUploadRef>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const uploads = useAtomValue(uploadsAtom)
  const isLogo = field === "logoUrl"

  const deleteLogoMutation = useAppMutation<AppResponse, void>(
    async () => {
      await deleteOrganizationLogo(value!)
      if (orgId) {
        await updateOrganizationLogo({ orgId, field, value: null })
      }
      return { ok: true, message: "Image deleted successfully." }
    },
    { onSuccess: () => onChange(null) }
  )

  const handleNewLogo = async (newUrl: string) => {
    const oldUrl = value
    onChange(newUrl)
    if (oldUrl) {
      deleteOrganizationLogo(oldUrl).catch((err) =>
        console.error("Failed to clean up old logo:", err)
      )
    }
    if (orgId) {
      try {
        await updateOrganizationLogo({ orgId, field, value: newUrl })
      } catch (err) {
        console.error("Failed to save logo to DB:", err)
      }
    }
    setTimeout(() => setDialogOpen(false), 600)
  }

  const files = uploads[uploadId]?.files ?? []
  const latestFile = files.length > 0 ? files[files.length - 1] : null
  const errorMessage = uploads[uploadId]?.errorMessage ?? null

  const avatar = value ? (
    <img
      src={value}
      alt="Company logo"
      className="h-[35px] w-[35px] rounded-xl object-contain bg-muted"
    />
  ) : (
    <div
      className="h-[35px] w-[35px] rounded-xl flex items-center justify-center text-[25px] font-bold text-white"
      style={{
        backgroundImage:
          "linear-gradient(to bottom right, #A5C8FF, #7B87FF, #6A4CFF)",
      }}
    >
      {orgName?.charAt(0).toUpperCase() ?? "?"}
    </div>
  )

  return (
    <div
      className={
        mode === "default"
          ? [styles.uploadRow, className].filter(Boolean).join(" ")
          : "relative"
      }
    >
      {mode === "avatar" ? (
        avatar
      ) : (
        <>
          <div className={styles.uploadPreview}>
            {value ? (
              <img src={value} alt={isLogo ? "Company logo" : "OpenGraph"} />
            ) : (
              "No image"
            )}
          </div>
          <div className={styles.uploadCopy}>
            <p className={styles.uploadTitle}>
              {isLogo ? "Company logo" : "OpenGraph image"}
            </p>
            <p className={styles.uploadHint}>
              {isLogo
                ? "Shown in your affiliate portal."
                : "Shown when your link is shared."}
            </p>
          </div>
          <div className={styles.uploadActions}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => fileUploadRef.current?.openFilePicker()}
            >
              {value ? "Change" : "Upload"}{" "}
              {uploadButtonLabel ? "image" : "logo"}
            </Button>
            {value && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                loading={deleteLogoMutation.isPending}
                onClick={() => deleteLogoMutation.mutate()}
              >
                Remove
              </Button>
            )}
          </div>
        </>
      )}

      <div className="absolute w-0 h-0 overflow-hidden opacity-0 pointer-events-none">
        <FileUploadRef
          ref={fileUploadRef}
          uploadId={uploadId}
          type="image"
          affiliate={affiliate}
          maxFiles={1}
          field={field}
          sharp={sharp}
          onFileSelected={() => setDialogOpen(true)}
          onUploadSuccess={(_, __, ___, url) => {
            handleNewLogo(url)
          }}
        />
      </div>

      <AppDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={dialogTitle}
        description={dialogDescription}
        affiliate={affiliate}
        showFooter={false}
      >
        {latestFile && (
          <SingleUploadProgress file={latestFile} errorMessage={errorMessage} />
        )}
      </AppDialog>
    </div>
  )
}
