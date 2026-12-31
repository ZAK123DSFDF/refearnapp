"use client"

import { useState } from "react"
import { useDropzone, type FileRejection } from "react-dropzone"
import { useSetAtom } from "jotai"
import { Upload } from "lucide-react"
import { addFileAtom, setErrorMessageAtom } from "@/store/UploadAtom"
import { useCustomToast } from "@/components/ui-custom/ShowCustomToast"
import { validateAndUploadFile } from "@/util/FileUpload"
import styles from "./FileUpload.module.css"

export interface FileUploadProps {
  uploadId: string
  type: "csv" | "image"
  endpoint?: string
  maxFiles?: number
  maxSizeMB?: number
  path?: string
  affiliate: boolean
  preview?: boolean
  onUploadSuccess?: (
    file: File,
    fileId: string,
    uploadId: string,
    url: string
  ) => void
  onUploadError?: (file: File, err: any, uploadId: string) => void
}

export function FileUpload({
  uploadId,
  type,
  endpoint,
  maxFiles = 100,
  maxSizeMB = 5,
  path,
  preview = false,
  affiliate = false,
  onUploadSuccess,
  onUploadError,
}: FileUploadProps) {
  const addFile = useSetAtom(addFileAtom)
  const setErrorMessage = useSetAtom(setErrorMessageAtom)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const { showCustomToast } = useCustomToast()
  const isCsv = type === "csv"

  const triggerError = (msg: string) => {
    setErrorMessage(uploadId, msg)
    showCustomToast({
      type: "error",
      title: "Upload Failed",
      description: msg,
      affiliate,
    })
  }

  const handleRejected = (rejection: FileRejection) => {
    const code = rejection.errors[0]?.code
    if (code === "too-many-files") {
      return triggerError(`You can only upload up to ${maxFiles} files.`)
    }
    if (code === "file-too-large") {
      return triggerError(`Each file must be under ${maxSizeMB}MB.`)
    }
    if (code === "file-invalid-type") {
      return triggerError(
        `Invalid file type. Please upload ${isCsv ? "CSV" : "image"} files.`
      )
    }
    triggerError("Something went wrong. Please try again.")
  }

  const handleSuccess = (
    file: File,
    fileId: string,
    id: string,
    url: string
  ) => {
    if (preview && !isCsv) setPreviewUrl(URL.createObjectURL(file))
    onUploadSuccess?.(file, fileId, id, url)
  }

  const handleFailure = (file: File, err: any, id: string) => {
    if (onUploadError) onUploadError(file, err, id)
    else console.error(err)
  }

  const handleDrop = (accepted: File[], rejected: FileRejection[]) => {
    if (rejected[0]) return handleRejected(rejected[0])
    setErrorMessage(uploadId, null)
    accepted.forEach((file) => {
      validateAndUploadFile({
        file,
        type,
        maxSizeMB,
        uploadId,
        path,
        endpoint,
        addFile,
        triggerError,
        handleSuccess,
        handleFailure,
      })
    })
  }

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: (isCsv
      ? {
          "text/csv": [".csv"],
          "application/vnd.ms-excel": [".csv"],
          "application/octet-stream": [".csv"],
        }
      : { "image/*": [] }) as Record<string, string[]>,
    maxFiles,
    maxSize: maxSizeMB * 1024 * 1024,
    onDrop: handleDrop,
  })

  return (
    <div>
      <div
        {...getRootProps({ className: styles.zone })}
        data-active={isDragActive}
      >
        <input {...getInputProps()} />
        <span className={styles.zoneIcon}>
          <Upload size={16} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <p className={styles.title}>
          Drop {isCsv ? "CSV files" : "images"} or click to browse
        </p>
        <p className={styles.hint}>
          {isCsv ? ".csv" : "Image files"}, up to {maxSizeMB}MB each
        </p>
      </div>
      {preview && previewUrl && (
        <img src={previewUrl} alt="Preview" className={styles.preview} />
      )}
    </div>
  )
}
