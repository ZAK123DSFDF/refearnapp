"use client"

import { useEffect, useRef, useState } from "react"
import { useAtom, useSetAtom } from "jotai"
import { ImagePlus, Loader2, X } from "lucide-react"
import { uploadsAtom, removeFileAtom } from "@/store/UploadAtom"
import { FileUploadRef } from "@/components/ui-custom/FileUploadRef"
import { deleteOrganizationLogo } from "@/app/(organization)/(auth)/create-company/action"
import styles from "./AffiliateDialogs.module.css"

export function MultiAssetUpload({
  uploadId,
  onImagesChange,
}: {
  uploadId: string
  onImagesChange: (urls: string[]) => void
}) {
  const [allUploads] = useAtom(uploadsAtom)
  const removeFile = useSetAtom(removeFileAtom)
  const fileRef = useRef<FileUploadRef>(null)
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set())
  const lastNotifiedRef = useRef<string>("")
  const files = allUploads[uploadId]?.files ?? []

  useEffect(() => {
    const urls = files
      .filter((f) => f.status === "success" && f.url)
      .map((f) => f.url as string)
    const key = JSON.stringify(urls)
    if (key !== lastNotifiedRef.current) {
      lastNotifiedRef.current = key
      onImagesChange(urls)
    }
  }, [files, onImagesChange])

  const handleDelete = async (fileId: string, url?: string) => {
    if (url) {
      setDeletingIds((prev) => new Set(prev).add(fileId))
      try {
        await deleteOrganizationLogo(url)
      } catch (error) {
        console.error("Failed to delete from storage:", error)
      } finally {
        setDeletingIds((prev) => {
          const next = new Set(prev)
          next.delete(fileId)
          return next
        })
      }
    }
    removeFile(uploadId, fileId)
  }

  return (
    <div className={styles.assets}>
      {files.map((file) => {
        const isDeleting = deletingIds.has(file.id)
        const isDone = file.status === "success" || file.status === "error"

        return (
          <div key={file.id} className={styles.tile}>
            {file.status === "success" && file.url && (
              <img src={file.url} alt="Marketing asset" />
            )}
            {file.status === "error" && (
              <span className={styles.failed}>Failed</span>
            )}
            {(!isDone || isDeleting) && (
              <Loader2 size={18} className={styles.spin} />
            )}
            {isDone && !isDeleting && (
              <button
                type="button"
                className={styles.remove}
                onClick={() => handleDelete(file.id, file.url)}
                aria-label="Remove asset"
              >
                <X size={12} />
              </button>
            )}
          </div>
        )
      })}

      <button
        type="button"
        className={styles.add}
        onClick={() => fileRef.current?.openFilePicker()}
      >
        <ImagePlus size={20} strokeWidth={1.75} aria-hidden="true" />
        Add asset
      </button>

      <div className="hidden">
        <FileUploadRef
          ref={fileRef}
          uploadId={uploadId}
          type="image"
          affiliate={false}
          maxFiles={10}
          path="marketing-assets"
        />
      </div>
    </div>
  )
}
