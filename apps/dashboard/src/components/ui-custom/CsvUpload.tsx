"use client"

import { Upload } from "lucide-react"
import { useQueryClient } from "@tanstack/react-query"
import { useAtomValue, useSetAtom } from "jotai"
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/arc/popover/popover"
import { Button } from "@/components/arc/button/button"
import { FileUpload } from "@/components/ui-custom/FileUpload"
import { UploadProgressList } from "@/components/ui-custom/UploadProgressList"
import { useCustomToast } from "@/components/ui-custom/ShowCustomToast"
import { addFileAtom, removeFileAtom, uploadsAtom } from "@/store/UploadAtom"
import styles from "./ui-chunk2.module.css"

interface CsvUploadPopoverProps {
  orgId?: string
  isTeam?: boolean
}

export default function CsvUploadPopover({
  orgId,
  isTeam = false,
}: CsvUploadPopoverProps) {
  const queryClient = useQueryClient()
  const uploads = useAtomValue(uploadsAtom)
  const removeFile = useSetAtom(removeFileAtom)
  const addFile = useSetAtom(addFileAtom)
  const { showCustomToast } = useCustomToast()

  const uploadEndpoint = orgId
    ? `/api/upload/csv?orgId=${encodeURIComponent(orgId)}${isTeam ? "&team=true" : ""}`
    : "/api/upload/csv"

  const handleUploadSuccess = (
    file: File,
    fileId: string,
    uploadId: string
  ) => {
    if (!orgId) return

    showCustomToast({
      type: "success",
      title: "Upload complete",
      description: `"${file.name}" was uploaded.`,
      affiliate: false,
    })

    setTimeout(() => removeFile(uploadId, fileId), 1500)

    queryClient.invalidateQueries({ queryKey: ["regular-payouts", orgId] })
    queryClient.invalidateQueries({ queryKey: ["unpaid-payouts", orgId] })
    queryClient.invalidateQueries({ queryKey: ["payout-history", orgId] })
  }

  const handleUploadError = (file: File) => {
    showCustomToast({
      type: "error",
      title: "Upload failed",
      description: `"${file.name}" could not be uploaded. Try again.`,
      affiliate: false,
    })
  }

  const handleRetry = async (uploadId: string, fileId: string) => {
    const upload = uploads[uploadId]
    if (!upload) return

    const failedFile = upload.files.find((f) => f.id === fileId)
    if (!failedFile) return

    removeFile(uploadId, fileId)

    try {
      const newId = await addFile(uploadId, failedFile.file)
      showCustomToast({
        type: "success",
        title: "Retry complete",
        description: `${failedFile.file.name} uploaded on retry.`,
        affiliate: false,
      })
      setTimeout(() => removeFile(uploadId, newId.id), 1500)
    } catch {
      showCustomToast({
        type: "error",
        title: "Retry failed",
        description: `${failedFile.file.name} could not be uploaded.`,
        affiliate: false,
      })
    }
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="secondary">
          <Upload size={15} strokeWidth={1.75} aria-hidden="true" />
          Upload CSV
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className={styles.csvPopover}>
        <div className={styles.csvStack}>
          <FileUpload
            uploadId="csvUpload"
            type="csv"
            affiliate={false}
            endpoint={uploadEndpoint}
            path="csvUpload"
            maxFiles={100}
            onUploadSuccess={handleUploadSuccess}
            onUploadError={handleUploadError}
          />
          <div className={styles.csvList}>
            <UploadProgressList
              uploadId="csvUpload"
              files={uploads["csvUpload"]?.files ?? []}
              errorMessage={uploads["csvUpload"]?.errorMessage ?? null}
              onRetry={handleRetry}
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
